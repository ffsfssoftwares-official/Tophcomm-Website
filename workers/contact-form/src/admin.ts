/**
 * Console API: public read endpoints (published config, uploaded images) and Access-protected admin endpoints.
 *
 *  GET  /api/config            published site config (public, cached 60 s)
 *  GET  /api/media/:id         an uploaded image (public, immutable)
 *  --- admin (Cloudflare Access + JWT verified here, X-Console header, allowed Origin) ---
 *  GET    /api/admin/login     redirects to the console after Access sign-in
 *  GET    /api/admin/state     { me, draft, published, history, media }
 *  PUT    /api/admin/draft     save the draft (sanitised)
 *  POST   /api/admin/publish   publish the draft as the next version
 *  POST   /api/admin/rollback  { version } publish an earlier version again
 *  POST   /api/admin/media     upload a png, jpeg or webp image (max 1.5 MB)
 *  DELETE /api/admin/media/:id delete an uploaded image
 *
 * Storage: the same KV namespace as the forms. Data is public site content only. No secrets.
 */
import { authenticate, type AccessEnv } from "./jwt";
import { audit, readJson } from "./guards";
import { handleReviewsAdmin, handleReviewsPublic } from "./reviews";
import { handleAnalyticsAdmin, handleAnalyticsPublic } from "./analytics";
import { handleChatAdmin, handleChatPublic } from "./chat";
import { handleBookingAdmin, handleBookingPublic } from "./booking";
import { handleFollowAdmin, handleFollowPublic } from "./followups";
import { handleFlowAdmin, handleFlowPublic } from "./flow";
import { handleGrowthAdmin } from "./growth";
import type { InsightsEnv } from "./insights-env";
import { DEFAULT_CONFIG, cleanText, sanitizeConfig, type SiteConfig } from "../../../shared/site-config";

export interface ApiEnv extends AccessEnv, InsightsEnv {
  ALLOWED_ORIGINS: string;
  FORMS_KV: KVNamespace;
  // Used by the reviews API (public submit and notification). Optional here so existing callers keep compiling.
  TURNSTILE_SECRET?: string;
  IP_HASH_SALT?: string;
  RATE_LIMIT_PER_HOUR?: string;
  MIN_FILL_MS?: string;
  MAIL_FROM?: string;
  MAIL_TO?: string;
  RESEND_API_KEY?: string;
  MAIL?: { send(message: unknown): Promise<void> };
  NOTIFY_TO?: string;
  SEQ_DAILY_CAP?: string;
  SEQ_RUN_CAP?: string;
}

const MAX_IMAGE_BYTES = 1_500_000;
const MAX_MEDIA = 200;
const MAX_HISTORY = 20;
const MAX_JSON_BYTES = 200_000;
const MEDIA_RE = /^[a-f0-9]{24}$/;

const BASE_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

const reply = (body: unknown, status: number, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...BASE_HEADERS, "Content-Type": "application/json; charset=utf-8", ...extra } });

function allowedOrigins(env: ApiEnv): string[] {
  return env.ALLOWED_ORIGINS.split(",").map((o) => o.trim());
}

/** Image type from magic bytes. SVG and anything else is refused (SVG can carry script). */
export function sniffImage(b: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | null {
  if (b.length > 12 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "image/png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

interface HistoryEntry { version: number; at: string; by: string }
interface AuditEntry { at: string; by: string; action: string; detail: string }

async function publishedConfig(env: ApiEnv): Promise<SiteConfig> {
  const raw = await readJson<unknown>("cfg:published", env);
  return raw ? sanitizeConfig(raw).config : structuredClone(DEFAULT_CONFIG);
}

const randomId = (): string => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join("");

async function handlePublic(request: Request, url: URL, env: ApiEnv): Promise<Response | null> {
  const cors = { "Access-Control-Allow-Origin": "*", "Cross-Origin-Resource-Policy": "cross-origin" };
  if (request.method !== "GET") return null;

  if (url.pathname === "/api/config") {
    const cache = typeof caches !== "undefined" ? (caches as unknown as { default: Cache }).default : null;
    const hit = cache ? await cache.match(request) : null;
    if (hit) return hit;
    const res = reply(await publishedConfig(env), 200, { ...cors, "Cache-Control": "public, max-age=60" });
    if (cache) await cache.put(request, res.clone());
    return res;
  }

  const m = /^\/api\/media\/([a-f0-9]{24})$/.exec(url.pathname);
  if (m) {
    const { value, metadata } = await env.FORMS_KV.getWithMetadata<{ type?: string }>(`media:${m[1]}`, "arrayBuffer");
    const type = metadata?.type;
    if (!value || (type !== "image/png" && type !== "image/jpeg" && type !== "image/webp")) return reply({ ok: false }, 404, cors);
    return new Response(value, {
      status: 200,
      headers: {
        ...BASE_HEADERS,
        ...cors,
        "Content-Type": type,
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  }
  return null;
}

export async function handleApi(request: Request, env: ApiEnv, ctx?: { waitUntil(p: Promise<unknown>): void }): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/")) return null;
  const origin = request.headers.get("Origin");
  const originOk = !!origin && allowedOrigins(env).includes(origin);

  const pub = await handlePublic(request, url, env);
  if (pub) return pub;
  const reviews = await handleReviewsPublic(request, url, env);
  if (reviews) return reviews;
  const analytics = await handleAnalyticsPublic(request, url, env);
  if (analytics) return analytics;
  const flow = await handleFlowPublic(request, url, env);
  if (flow) return flow;
  const chat = await handleChatPublic(request, url, env);
  if (chat) return chat;
  const booking = await handleBookingPublic(request, url, env, ctx);
  if (booking) return booking;
  const unsub = await handleFollowPublic(request, url, env);
  if (unsub) return unsub;

  if (request.method === "OPTIONS" && (url.pathname === "/api/config" || url.pathname.startsWith("/api/media/"))) {
    return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Max-Age": "600" } });
  }
  if (!url.pathname.startsWith("/api/admin")) return reply({ ok: false }, 404);

  // ----- admin -----
  const cors: Record<string, string> = originOk
    ? { "Access-Control-Allow-Origin": origin!, "Access-Control-Allow-Credentials": "true", "Access-Control-Allow-Headers": "Content-Type, X-Console, X-File-Name", "Access-Control-Allow-Methods": "GET, PUT, POST, DELETE, OPTIONS", "Access-Control-Max-Age": "600", Vary: "Origin", "Cache-Control": "no-store" }
    : { Vary: "Origin", "Cache-Control": "no-store" };
  if (request.method === "OPTIONS") return new Response(null, { status: originOk ? 204 : 403, headers: cors });

  const auth = await authenticate(request, env);
  if (!auth.ok) return reply({ ok: false, error: auth.reason === "not_configured" ? "access_not_configured" : "unauthorized" }, auth.reason === "not_configured" ? 503 : 401, cors);
  const me = auth.email;

  // A stolen admin session still cannot hammer the store: at most 120 changes per hour per administrator.
  if (request.method !== "GET") {
    const key = `adm:rl:${me.toLowerCase()}:${Math.floor(Date.now() / 3_600_000)}`;
    const n = parseInt((await env.FORMS_KV.get(key)) ?? "0", 10) || 0;
    if (n >= 120) return reply({ ok: false, error: "rate_limited" }, 429, { ...cors, "Retry-After": "3600" });
    await env.FORMS_KV.put(key, String(n + 1), { expirationTtl: 7200 });
  }

  if (request.method === "GET" && url.pathname === "/api/admin/login") {
    return new Response(null, { status: 302, headers: { Location: `${allowedOrigins(env)[0]}/console`, "Cache-Control": "no-store" } });
  }

  // State-changing requests must come from the site itself and carry the custom header (forces a CORS preflight).
  if (request.method !== "GET") {
    if (!originOk || request.headers.get("X-Console") !== "1") return reply({ ok: false, error: "forbidden" }, 403, cors);
  } else if (!originOk && url.pathname !== "/api/admin/login") {
    return reply({ ok: false, error: "forbidden" }, 403, cors);
  }

  const kv = env.FORMS_KV;

  if (request.method === "GET" && url.pathname === "/api/admin/state") {
    const published = await publishedConfig(env);
    const draftRaw = await readJson<unknown>("cfg:draft", env);
    const draft = draftRaw ? sanitizeConfig(draftRaw).config : published;
    const history = (await readJson<HistoryEntry[]>("cfg:history", env)) ?? [];
    const listed = await kv.list<{ type?: string; size?: number; name?: string; at?: string }>({ prefix: "media:", limit: MAX_MEDIA });
    const media = listed.keys.map((k) => ({ id: k.name.slice(6), type: k.metadata?.type ?? "", size: k.metadata?.size ?? 0, name: k.metadata?.name ?? "", at: k.metadata?.at ?? "" }));
    const activity = ((await readJson<AuditEntry[]>("cfg:audit", env)) ?? []).slice(0, 30);
    return reply({ ok: true, me, draft, published, history, media, activity }, 200, cors);
  }

  if (request.method === "PUT" && url.pathname === "/api/admin/draft") {
    const raw = await request.text();
    if (raw.length > MAX_JSON_BYTES) return reply({ ok: false, error: "too_large" }, 413, cors);
    let parsed: unknown;
    try { parsed = JSON.parse(raw); } catch { return reply({ ok: false, error: "bad_json" }, 400, cors); }
    const { config, issues } = sanitizeConfig(parsed);
    await kv.put("cfg:draft", JSON.stringify(config));
    await audit(env, me, "draft_saved", issues.length ? `${issues.length} value(s) rejected` : "");
    return reply({ ok: true, draft: config, issues }, 200, cors);
  }

  if (request.method === "POST" && (url.pathname === "/api/admin/publish" || url.pathname === "/api/admin/rollback")) {
    let source: SiteConfig | null;
    if (url.pathname === "/api/admin/publish") {
      const d = await readJson<unknown>("cfg:draft", env);
      source = d ? sanitizeConfig(d).config : null;
      if (!source) return reply({ ok: false, error: "no_draft" }, 409, cors);
    } else {
      let target = 0;
      try { target = Number(((await request.json()) as { version?: unknown }).version); } catch { /* handled below */ }
      const snap = Number.isInteger(target) && target > 0 ? await readJson<unknown>(`cfg:v:${target}`, env) : null;
      if (!snap) return reply({ ok: false, error: "unknown_version" }, 404, cors);
      source = sanitizeConfig(snap).config;
      await kv.put("cfg:draft", JSON.stringify(source));
    }
    const history = (await readJson<HistoryEntry[]>("cfg:history", env)) ?? [];
    const version = (history[0]?.version ?? 0) + 1;
    const at = new Date().toISOString();
    const published: SiteConfig = { ...source, version, updatedAt: at };
    await kv.put(`cfg:v:${version}`, JSON.stringify(published));
    await kv.put("cfg:published", JSON.stringify(published));
    const next = [{ version, at, by: me }, ...history];
    for (const old of next.slice(MAX_HISTORY)) await kv.delete(`cfg:v:${old.version}`);
    await kv.put("cfg:history", JSON.stringify(next.slice(0, MAX_HISTORY)));
    if (typeof caches !== "undefined") await (caches as unknown as { default: Cache }).default.delete(new Request(`${url.origin}/api/config`));
    await audit(env, me, url.pathname.endsWith("/rollback") ? "restored" : "published", `version ${version}`);
    return reply({ ok: true, version, published }, 200, cors);
  }

  if (request.method === "POST" && url.pathname === "/api/admin/media") {
    if (Number(request.headers.get("Content-Length") ?? "0") > MAX_IMAGE_BYTES) return reply({ ok: false, error: "too_large" }, 413, cors);
    const buf = new Uint8Array(await request.arrayBuffer());
    if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) return reply({ ok: false, error: buf.length ? "too_large" : "empty" }, buf.length ? 413 : 400, cors);
    const type = sniffImage(buf);
    if (!type) return reply({ ok: false, error: "unsupported_type" }, 415, cors);
    const existing = await kv.list({ prefix: "media:", limit: MAX_MEDIA + 1 });
    if (existing.keys.length >= MAX_MEDIA) return reply({ ok: false, error: "library_full" }, 409, cors);
    const id = randomId();
    const name = cleanText(decodeURIComponent(request.headers.get("X-File-Name") ?? "image"), 80) || "image";
    await kv.put(`media:${id}`, buf, { metadata: { type, size: buf.length, name, at: new Date().toISOString() } });
    await audit(env, me, "image_uploaded", name);
    return reply({ ok: true, id }, 200, cors);
  }

  const del = request.method === "DELETE" ? /^\/api\/admin\/media\/([a-f0-9]{24})$/.exec(url.pathname) : null;
  if (del && MEDIA_RE.test(del[1])) {
    await kv.delete(`media:${del[1]}`);
    await audit(env, me, "image_deleted", del[1]);
    return reply({ ok: true }, 200, cors);
  }

  const reviewsAdmin = await handleReviewsAdmin(request, url, env, me, cors);
  if (reviewsAdmin) return reviewsAdmin;
  const analyticsAdmin = await handleAnalyticsAdmin(request, url, env, me, cors);
  if (analyticsAdmin) return analyticsAdmin;
  const chatAdmin = await handleChatAdmin(request, url, env, me, cors);
  if (chatAdmin) return chatAdmin;
  const flowAdmin = await handleFlowAdmin(request, url, env, me, cors);
  if (flowAdmin) return flowAdmin;
  const bookingAdmin = await handleBookingAdmin(request, url, env, me, cors);
  if (bookingAdmin) return bookingAdmin;
  const followAdmin = await handleFollowAdmin(request, url, env, me, cors);
  if (followAdmin) return followAdmin;
  const growthAdmin = await handleGrowthAdmin(request, url, env, me, cors);
  if (growthAdmin) return growthAdmin;

  return reply({ ok: false, error: "not_found" }, 404, cors);
}
