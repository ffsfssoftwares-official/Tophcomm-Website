/**
 * Client reviews. Reviews are written ONLY by people you invite: an administrator creates a private, single-use,
 * expiring invite link in the console, the client writes their own review, and an administrator approves or rejects it.
 * Approved reviews are live immediately (no site publish needed). Nothing is seeded, and the console cannot edit the
 * words of a review, so everything shown is exactly what the client wrote.
 *
 *  GET  /api/reviews                       public: switches, approved reviews, rating summary, platform links (cached 60 s)
 *  GET  /api/reviews/invite?t=<token>      public: is this invite still valid? (returns who it was made for)
 *  POST /api/reviews/submit                public: Turnstile, honeypot, time-trap, rate limit, one use per invite
 *  --- admin (Cloudflare Access, same checks as the rest of the console) ---
 *  GET  /api/admin/reviews                 settings, every review, outstanding invites, stats
 *  POST /api/admin/reviews/invite          { labels[], kind }  create up to 20 invite links
 *  POST /api/admin/reviews/invite/revoke   { token }
 *  POST /api/admin/reviews/decide          { id, action: approve | reject | unapprove | delete, sourceLabel?, sourceUrl? }
 *  PUT  /api/admin/reviews/settings        { pageEnabled, tabEnabled, links[] }
 *
 * Stored in the same KV namespace. Reviews hold a display name, a role, a company, a rating and text the reviewer chose to
 * publish. No email address, no IP address and no secret is stored with a review.
 */
import { z } from "zod";
import { cleanText } from "../../../shared/site-config";
import { audit, randomHex, rateLimited, readJson, verifyTurnstile, type GuardEnv } from "./guards";

export interface ReviewEnv extends GuardEnv {
  ALLOWED_ORIGINS: string;
  MIN_FILL_MS?: string;
  MAIL_FROM?: string;
  MAIL_TO?: string;
  RESEND_API_KEY?: string;
}

export type ReviewKind = "company" | "individual";
export type ReviewStatus = "pending" | "approved" | "rejected";
export interface ReviewSettings { pageEnabled: boolean; tabEnabled: boolean; links: { label: string; url: string }[] }
export interface ReviewItem {
  id: string; kind: ReviewKind; label: string; name: string; role: string; company: string; rating: number; text: string;
  status: ReviewStatus; createdAt: string; decidedAt?: string; decidedBy?: string; sourceLabel: string; sourceUrl: string;
}
interface Invite { label: string; kind: ReviewKind; createdAt: string; createdBy: string; expiresAt: string; usedAt?: string; reviewId?: string }
interface ItemMeta { status: ReviewStatus; rating: number; at: string }

const TOKEN_RE = /^[a-f0-9]{32}$/;
const ID_RE = /^[a-f0-9]{24}$/;
const MAX_ITEMS = 300;
const MAX_INVITES = 100;
const INVITE_TTL_SECONDS = 60 * 24 * 3600;
const MAX_BODY = 8 * 1024;
const DEFAULT_SETTINGS: ReviewSettings = { pageEnabled: true, tabEnabled: true, links: [] };

const BASE_HEADERS: Record<string, string> = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
const reply = (body: unknown, status: number, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...BASE_HEADERS, "Content-Type": "application/json; charset=utf-8", ...extra } });

const noControl = (v: string) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202E]/.test(v);
const text = (min: number, max: number) => z.string().trim().min(min).max(max).refine(noControl);

/** An https:// address with a real host, no embedded credentials, at most 300 characters. Anything else becomes "". */
export function httpsUrl(v: unknown): string {
  if (typeof v !== "string" || v.length > 300) return "";
  try {
    const u = new URL(v.trim());
    if (u.protocol !== "https:" || !u.hostname.includes(".") || u.username || u.password) return "";
    return u.toString();
  } catch {
    return "";
  }
}

export function sanitizeSettings(raw: unknown): ReviewSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const links: ReviewSettings["links"] = [];
  if (Array.isArray(r.links)) {
    for (const l of r.links.slice(0, 10)) {
      if (!l || typeof l !== "object") continue;
      const label = cleanText(String((l as Record<string, unknown>).label ?? ""), 40);
      const url = httpsUrl((l as Record<string, unknown>).url);
      if (label && url) links.push({ label, url });
    }
  }
  return { pageEnabled: r.pageEnabled !== false, tabEnabled: r.tabEnabled !== false, links };
}

async function settings(env: ReviewEnv): Promise<ReviewSettings> {
  const raw = await readJson<unknown>("rev:set", env);
  return raw ? sanitizeSettings(raw) : { ...DEFAULT_SETTINGS };
}

export function summarize(items: { rating: number }[]) {
  const distribution = [0, 0, 0, 0, 0];
  let sum = 0;
  for (const i of items) {
    if (i.rating >= 1 && i.rating <= 5) { distribution[i.rating - 1]++; sum += i.rating; }
  }
  const count = distribution.reduce((a, b) => a + b, 0);
  return { count, average: count ? Math.round((sum / count) * 10) / 10 : 0, distribution };
}

const publicView = (i: ReviewItem) => ({
  id: i.id, kind: i.kind, name: i.name, role: i.role, company: i.company, rating: i.rating, text: i.text,
  at: i.createdAt.slice(0, 10), sourceLabel: i.sourceLabel, sourceUrl: i.sourceUrl,
});

const cache = () => (typeof caches !== "undefined" ? (caches as unknown as { default: Cache }).default : null);
const dropPublicCache = async (origin: string) => { const c = cache(); if (c) await c.delete(new Request(`${origin}/api/reviews`)); };

async function approvedItems(env: ReviewEnv): Promise<ReviewItem[]> {
  const listed = await env.FORMS_KV.list<ItemMeta>({ prefix: "rev:item:", limit: 1000 });
  const keys = listed.keys.filter((k) => k.metadata?.status === "approved").slice(0, 150);
  const rows = await Promise.all(keys.map((k) => readJson<ReviewItem>(k.name, env)));
  return rows.filter((r): r is ReviewItem => !!r && r.status === "approved").sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function allItems(env: ReviewEnv): Promise<ReviewItem[]> {
  const listed = await env.FORMS_KV.list({ prefix: "rev:item:", limit: 1000 });
  const rows = await Promise.all(listed.keys.map((k) => readJson<ReviewItem>(k.name, env)));
  return rows.filter((r): r is ReviewItem => !!r).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

const putItem = (env: ReviewEnv, item: ReviewItem) =>
  env.FORMS_KV.put(`rev:item:${item.id}`, JSON.stringify(item), { metadata: { status: item.status, rating: item.rating, at: item.createdAt } satisfies ItemMeta });

async function notify(env: ReviewEnv, label: string, rating: number): Promise<void> {
  if (!env.RESEND_API_KEY || !env.MAIL_TO || !env.MAIL_FROM) return;
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: `Tophcomm Forms <${env.MAIL_FROM}>`,
        to: env.MAIL_TO.split(",").map((a) => a.trim()).filter(Boolean),
        subject: "[tophcomm.systems] A review is waiting for your approval",
        text: `${label} sent a ${rating}-star review. Approve or reject it in Console > Reviews.`,
      }),
    });
  } catch { /* best effort */ }
}

const submitSchema = z
  .object({
    token: z.string().regex(TOKEN_RE),
    name: text(2, 80),
    role: text(0, 80),
    company: text(0, 100),
    rating: z.number().int().min(1).max(5),
    text: text(20, 1000),
    consent: z.literal(true),
    turnstileToken: z.string().min(1).max(4096),
    startedAt: z.number().int(),
    website: z.string().max(200).optional(), // honeypot
  })
  .strict();

// ----------------------------------------------------------------------------------------------- public endpoints
export async function handleReviewsPublic(request: Request, url: URL, env: ReviewEnv): Promise<Response | null> {
  if (!url.pathname.startsWith("/api/reviews")) return null;
  const origin = request.headers.get("Origin");
  const allowed = env.ALLOWED_ORIGINS.split(",").map((o) => o.trim());
  const originOk = !!origin && allowed.includes(origin);
  const echo: Record<string, string> = originOk ? { "Access-Control-Allow-Origin": origin!, Vary: "Origin" } : { Vary: "Origin" };

  if (request.method === "OPTIONS") {
    return new Response(null, { status: originOk ? 204 : 403, headers: { ...echo, "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "600" } });
  }

  if (request.method === "GET" && url.pathname === "/api/reviews") {
    const c = cache();
    const hit = c ? await c.match(request) : null;
    if (hit) return hit;
    const s = await settings(env);
    const live = s.pageEnabled || s.tabEnabled;
    const items = live ? await approvedItems(env) : [];
    const body = { ok: true, pageEnabled: s.pageEnabled, tabEnabled: s.tabEnabled, ...summarize(items), reviews: s.pageEnabled ? items.map(publicView) : [], links: s.pageEnabled ? s.links : [] };
    const res = reply(body, 200, { "Access-Control-Allow-Origin": "*", "Cross-Origin-Resource-Policy": "cross-origin", "Cache-Control": "public, max-age=60" });
    if (c) await c.put(request, res.clone());
    return res;
  }

  if (request.method === "GET" && url.pathname === "/api/reviews/invite") {
    const t = url.searchParams.get("t") ?? "";
    const inv = TOKEN_RE.test(t) ? await readJson<Invite>(`rev:inv:${t}`, env) : null;
    if (!inv || inv.usedAt || Date.parse(inv.expiresAt) < Date.now()) return reply({ ok: false }, 404, { ...echo, "Cache-Control": "no-store" });
    return reply({ ok: true, label: inv.label, kind: inv.kind }, 200, { ...echo, "Cache-Control": "no-store" });
  }

  if (request.method === "POST" && url.pathname === "/api/reviews/submit") {
    const h = { ...echo, "Cache-Control": "no-store" };
    if (!originOk) return reply({ ok: false }, 403, h);
    if (!(request.headers.get("Content-Type") ?? "").toLowerCase().startsWith("application/json")) return reply({ ok: false }, 415, h);
    if (Number(request.headers.get("Content-Length") ?? "0") > MAX_BODY) return reply({ ok: false }, 413, h);
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > MAX_BODY) return reply({ ok: false }, 413, h);
    let body: z.infer<typeof submitSchema>;
    try { body = submitSchema.parse(JSON.parse(raw)); } catch { return reply({ ok: false }, 422, h); }

    if (body.website) return reply({ ok: true }, 200, h); // honeypot: pretend success
    const elapsed = Date.now() - body.startedAt;
    if (elapsed < Math.max(Number(env.MIN_FILL_MS) || 3000, 8000) || elapsed > 86_400_000) return reply({ ok: false }, 400, h);
    const ip = request.headers.get("CF-Connecting-IP") ?? "0.0.0.0";
    if (await rateLimited(ip, env, "rv", 5)) return reply({ ok: false }, 429, { ...h, "Retry-After": "3600" });
    if (!(await verifyTurnstile(body.turnstileToken, ip, env))) return reply({ ok: false }, 403, h);

    const inv = await readJson<Invite>(`rev:inv:${body.token}`, env);
    if (!inv || inv.usedAt || Date.parse(inv.expiresAt) < Date.now()) return reply({ ok: false, error: "invite" }, 410, h);
    const existing = await env.FORMS_KV.list({ prefix: "rev:item:", limit: MAX_ITEMS + 1 });
    if (existing.keys.length >= MAX_ITEMS) return reply({ ok: false, error: "full" }, 409, h);

    const id = randomHex(12);
    const item: ReviewItem = {
      id, kind: inv.kind, label: inv.label, name: cleanText(body.name, 80), role: cleanText(body.role, 80), company: cleanText(body.company, 100),
      rating: body.rating, text: cleanText(body.text, 1000), status: "pending", createdAt: new Date().toISOString(), sourceLabel: "", sourceUrl: "",
    };
    const ttl = Math.max(60, Math.floor((Date.parse(inv.expiresAt) - Date.now()) / 1000));
    await env.FORMS_KV.put(`rev:inv:${body.token}`, JSON.stringify({ ...inv, usedAt: item.createdAt, reviewId: id }), { expirationTtl: ttl });
    await putItem(env, item);
    await notify(env, inv.label, item.rating);
    return reply({ ok: true }, 200, h);
  }

  return reply({ ok: false }, 404, echo);
}

// ----------------------------------------------------------------------------------------------- admin endpoints
async function jsonBody(request: Request): Promise<Record<string, unknown> | null> {
  const raw = await request.text();
  if (raw.length > 20_000) return null;
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch { return null; }
}

export async function handleReviewsAdmin(request: Request, url: URL, env: ReviewEnv, me: string, cors: Record<string, string>): Promise<Response | null> {
  if (!url.pathname.startsWith("/api/admin/reviews")) return null;
  const kv = env.FORMS_KV;

  if (request.method === "GET" && url.pathname === "/api/admin/reviews") {
    const [s, items, invList] = await Promise.all([settings(env), allItems(env), kv.list({ prefix: "rev:inv:", limit: 200 })]);
    const invs = await Promise.all(invList.keys.map(async (k) => ({ token: k.name.slice(8), inv: await readJson<Invite>(k.name, env) })));
    const invites = invs
      .filter((x): x is { token: string; inv: Invite } => !!x.inv)
      .map((x) => ({ token: x.token, label: x.inv.label, kind: x.inv.kind, createdAt: x.inv.createdAt, expiresAt: x.inv.expiresAt, used: !!x.inv.usedAt }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const approved = items.filter((i) => i.status === "approved");
    const stats = { ...summarize(approved), pending: items.filter((i) => i.status === "pending").length, rejected: items.filter((i) => i.status === "rejected").length, invitesOpen: invites.filter((i) => !i.used).length };
    return reply({ ok: true, settings: s, items, invites, stats }, 200, cors);
  }

  if (request.method === "POST" && url.pathname === "/api/admin/reviews/invite") {
    const b = await jsonBody(request);
    const kind: ReviewKind = b?.kind === "individual" ? "individual" : "company";
    const labels = Array.isArray(b?.labels) ? (b!.labels as unknown[]).map((l) => cleanText(String(l ?? ""), 100)).filter(Boolean).slice(0, 20) : [];
    if (labels.length === 0) return reply({ ok: false, error: "no_labels" }, 400, cors);
    const open = await kv.list({ prefix: "rev:inv:", limit: MAX_INVITES + 1 });
    if (open.keys.length + labels.length > MAX_INVITES) return reply({ ok: false, error: "too_many_invites" }, 409, cors);
    const now = Date.now();
    const created = [];
    for (const label of labels) {
      const token = randomHex(16);
      const inv: Invite = { label, kind, createdAt: new Date(now).toISOString(), createdBy: me, expiresAt: new Date(now + INVITE_TTL_SECONDS * 1000).toISOString() };
      await kv.put(`rev:inv:${token}`, JSON.stringify(inv), { expirationTtl: INVITE_TTL_SECONDS });
      created.push({ token, label, kind, expiresAt: inv.expiresAt });
    }
    await audit(env, me, "review_invites_created", `${created.length}`);
    return reply({ ok: true, invites: created }, 200, cors);
  }

  if (request.method === "POST" && url.pathname === "/api/admin/reviews/invite/revoke") {
    const t = String((await jsonBody(request))?.token ?? "");
    if (!TOKEN_RE.test(t)) return reply({ ok: false, error: "bad_token" }, 400, cors);
    await kv.delete(`rev:inv:${t}`);
    await audit(env, me, "review_invite_revoked", "");
    return reply({ ok: true }, 200, cors);
  }

  if (request.method === "POST" && url.pathname === "/api/admin/reviews/decide") {
    const b = await jsonBody(request);
    const id = String(b?.id ?? "");
    const action = String(b?.action ?? "");
    if (!ID_RE.test(id) || !["approve", "reject", "unapprove", "delete"].includes(action)) return reply({ ok: false, error: "bad_request" }, 400, cors);
    const item = await readJson<ReviewItem>(`rev:item:${id}`, env);
    if (!item) return reply({ ok: false, error: "not_found" }, 404, cors);
    if (action === "delete") {
      await kv.delete(`rev:item:${id}`);
    } else {
      item.status = action === "approve" ? "approved" : action === "reject" ? "rejected" : "pending";
      item.decidedAt = new Date().toISOString();
      item.decidedBy = cleanText(me, 120);
      if (action === "approve") {
        // Optional link back to where the client also posted this (LinkedIn, Facebook, a job board, and so on).
        const sourceUrl = httpsUrl(b?.sourceUrl);
        item.sourceUrl = sourceUrl;
        item.sourceLabel = sourceUrl ? cleanText(String(b?.sourceLabel ?? ""), 40) : "";
      }
      await putItem(env, item);
    }
    await dropPublicCache(url.origin);
    await audit(env, me, `review_${action}`, item.label);
    return reply({ ok: true }, 200, cors);
  }

  if (request.method === "PUT" && url.pathname === "/api/admin/reviews/settings") {
    const b = await jsonBody(request);
    if (!b) return reply({ ok: false, error: "bad_json" }, 400, cors);
    const s = sanitizeSettings(b);
    await kv.put("rev:set", JSON.stringify(s));
    await dropPublicCache(url.origin);
    await audit(env, me, "review_settings", `page ${s.pageEnabled ? "on" : "off"}, tab ${s.tabEnabled ? "on" : "off"}`);
    return reply({ ok: true, settings: s }, 200, cors);
  }

  return reply({ ok: false, error: "not_found" }, 404, cors);
}
