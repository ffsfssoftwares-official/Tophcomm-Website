/**
 * First-party, cookieless analytics. Nothing is stored in the visitor's browser. Nothing leaves your Cloudflare account.
 *
 *  POST /api/collect                     public: one small JSON beacon per page view / page exit / named event
 *  GET  /api/features                    public: tells the site which features are on (cached 60 s)
 *  GET  /api/admin/analytics?days=30     admin: every number on the Insights dashboard, in one call
 *  PUT  /api/admin/analytics/settings    admin: { enabled }   the on/off switch
 *
 * Privacy by construction:
 *  - the raw IP address and raw user agent are never stored; they are hashed together with a daily-changing salt into "vid",
 *    so the same person cannot be followed from one day to the next, and the hash cannot be reversed;
 *  - the user agent is reduced to browser, operating system and device class; the screen to a size bucket; the language to two letters;
 *  - paths are stripped of query strings and token-like segments; only utm_* campaign tags are kept from the address;
 *  - visitors who send Do Not Track or Global Privacy Control are not recorded; the console and obvious bots are never recorded;
 *  - geography is the coarse place Cloudflare already derives from the connection (country, region, city) and the network name.
 */
import { audit, sha256Hex } from "./guards";
import type { InsightsEnv } from "./insights-env";

export interface AnalyticsEnv extends InsightsEnv {
  FORMS_KV: KVNamespace;
  ALLOWED_ORIGINS: string;
  IP_HASH_SALT?: string;
  /** Most visit events stored in 24 hours. Each one costs about 4 database writes against the 100,000 a day free allowance. */
  ANALYTICS_DAILY_CAP?: string;
}

const TZ_OFFSET = 8 * 3600; // Philippine time for the daily chart
const RETENTION_DAYS = 400;
const MAX_BODY = 2048;
const SESSION_GAP = 1800;

const BOT = /bot|crawl|spider|slurp|facebookexternalhit|embedly|preview|lighthouse|pagespeed|headless|phantom|puppeteer|playwright|selenium|curl\/|wget|python-requests|httpclient|monitor|uptime|pingdom|statuscake|GTmetrix/i;
const SEARCH = /(^|\.)(google|bing|duckduckgo|yahoo|baidu|yandex|ecosia|brave|startpage|naver|seznam|qwant|kagi)\./i;
const SOCIAL = /(^|\.)(facebook|fb|instagram|linkedin|lnkd|twitter|x|t|reddit|youtube|youtu|tiktok|pinterest|whatsapp|wa|telegram|t|messenger|viber|threads|bsky|mastodon)\./i;

export const allowedOrigins = (env: { ALLOWED_ORIGINS: string }) => env.ALLOWED_ORIGINS.split(",").map((o) => o.trim()).filter(Boolean);

const noControl = (v: string) => v.replace(/[\u0000-\u001F\u007F\u202E\u2028\u2029]/g, "");
const slug = (v: unknown, max: number) => (typeof v === "string" ? v.toLowerCase().replace(/[^a-z0-9 _.+\-]/g, "").trim().slice(0, max) : "");

export function parseUa(ua: string): { browser: string; os: string; device: string } {
  const browser = /Edg(e|A|iOS)?\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox|FxiOS/.test(ua) ? "Firefox"
    : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : ua ? "Other" : "";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad|iPod/.test(ua) ? "iOS" : /Mac OS X|Macintosh/.test(ua) ? "macOS" : /CrOS/.test(ua) ? "ChromeOS" : /Linux/.test(ua) ? "Linux" : ua ? "Other" : "";
  const device = /iPad|Tablet|PlayBook|Silk/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua)) ? "Tablet" : /Mobi|iPhone|iPod|Android/.test(ua) ? "Mobile" : ua ? "Desktop" : "";
  return { browser, os, device };
}

export function screenBucket(w: number): string {
  if (!(w > 0)) return "";
  return w < 480 ? "Under 480 px" : w < 768 ? "480 to 767 px" : w < 1024 ? "768 to 1023 px" : w < 1440 ? "1024 to 1439 px" : "1440 px and wider";
}

/** Normalises a page path. Returns null for pages that must never be recorded (the console). */
export function cleanPath(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let p = raw.split("#")[0].split("?")[0].trim();
  if (!p.startsWith("/") || p.length > 160 || /[^\w\-./~%]/.test(p)) return null;
  if (/^\/console(\/|$)/i.test(p)) return null;
  p = p.replace(/\/{2,}/g, "/").replace(/\/+$/, "") || "/";
  return p.split("/").map((s) => (/^[a-f0-9]{16,}$/i.test(s) || /^\d{9,}$/.test(s) ? ":id" : s)).join("/");
}

export function classify(refHost: string, medium: string): string {
  if (/^(cpc|ppc|paid|paidsearch|paid-social|display|ads?)$/.test(medium)) return "Paid";
  if (/^(email|e-mail|newsletter)$/.test(medium)) return "Email";
  if (/^(social|social-media|sm)$/.test(medium)) return "Social";
  if (/^(organic)$/.test(medium)) return "Search";
  if (refHost) return SEARCH.test(refHost + ".") ? "Search" : SOCIAL.test(refHost + ".") ? "Social" : "Referral";
  return "Direct";
}

// ----- settings -----
const SETTINGS_KEY = "an:settings";
let cached: { at: number; enabled: boolean } | null = null;
export async function analyticsEnabled(env: AnalyticsEnv): Promise<boolean> {
  if (!env.DB) return false;
  if (cached && Date.now() - cached.at < 60_000) return cached.enabled;
  let enabled = true;
  try {
    const raw = await env.FORMS_KV.get(SETTINGS_KEY);
    if (raw) enabled = JSON.parse(raw).enabled !== false;
  } catch { /* default on */ }
  cached = { at: Date.now(), enabled };
  return enabled;
}
export const resetAnalyticsCache = () => { cached = null; budget = null; };

// ----- daily write budget (protects the free database quota from a flood of fake visits) -----
let budget: { at: number; n: number } | null = null;
const dailyCap = (env: AnalyticsEnv) => Math.min(50_000, Math.max(1_000, Math.round(Number(env.ANALYTICS_DAILY_CAP)) || 12_000));
async function overBudget(env: AnalyticsEnv): Promise<boolean> {
  const now = Date.now();
  if (!budget || now - budget.at > 30_000) {
    try {
      const row = (await env.DB!.prepare("SELECT COUNT(*) AS n FROM events WHERE type != 'chat' AND ts >= ?").bind(Math.floor(now / 1000) - 86400).first()) as { n?: number } | null;
      budget = { at: now, n: Number(row?.n ?? 0) };
    } catch { return false; } // if the check itself fails, keep counting visits rather than blind the dashboard
  } else budget.n += 1; // between refreshes, count what this isolate adds
  return budget.n >= dailyCap(env);
}

// ----- ingest -----
const hits = new Map<string, { n: number; t: number }>();
function burst(vid: string): boolean {
  const now = Date.now();
  if (hits.size > 5000) hits.clear();
  const h = hits.get(vid);
  if (!h || now - h.t > 60_000) { hits.set(vid, { n: 1, t: now }); return false; }
  return ++h.n > 90;
}

const intIn = (v: unknown, lo: number, hi: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : 0; };

export async function handleCollect(request: Request, env: AnalyticsEnv): Promise<Response> {
  const origin = request.headers.get("Origin");
  const ok = !!origin && allowedOrigins(env).includes(origin);
  const headers: Record<string, string> = ok ? { "Access-Control-Allow-Origin": origin!, "Access-Control-Allow-Credentials": "true", Vary: "Origin" } : { Vary: "Origin" };
  const done = () => new Response(null, { status: 204, headers });
  if (request.method === "OPTIONS") return new Response(null, { status: ok ? 204 : 403, headers: { ...headers, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "600" } });
  if (request.method !== "POST" || !ok || !env.DB || !env.IP_HASH_SALT) return done();
  if (request.headers.get("DNT") === "1" || request.headers.get("Sec-GPC") === "1") return done();
  const ua = (request.headers.get("User-Agent") ?? "").slice(0, 400);
  if (!ua || BOT.test(ua)) return done();
  if (!(await analyticsEnabled(env))) return done();

  let body: Record<string, unknown>;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return done();
    body = JSON.parse(text);
    if (!body || typeof body !== "object" || Array.isArray(body)) return done();
  } catch { return done(); }

  const type = body.t === "pv" || body.t === "end" || body.t === "ev" ? (body.t as "pv" | "end" | "ev") : null;
  const path = cleanPath(body.p);
  if (!type || path === null) return done();

  const ip = request.headers.get("CF-Connecting-IP") ?? "";
  const day = new Date().toISOString().slice(0, 10);
  const vid = (await sha256Hex(`${env.IP_HASH_SALT}|${day}|${ip}|${ua}`)).slice(0, 20);
  if (burst(vid)) return done();
  if (await overBudget(env)) return done();

  const cf = (request as Request & { cf?: Record<string, unknown> }).cf ?? {};
  const geo = (k: string, max: number) => (typeof cf[k] === "string" ? noControl(cf[k] as string).slice(0, max) : "");
  const { browser, os, device } = parseUa(ua);
  const row = {
    ts: Math.floor(Date.now() / 1000), vid, type, entry: 0, path, ref_host: "", channel: "", utm_source: "", utm_medium: "", utm_campaign: "",
    country: /^[A-Z]{2}$/.test(geo("country", 2)) ? geo("country", 2) : "", region: geo("region", 60), city: geo("city", 60), org: geo("asOrganization", 80),
    device, browser, os, lang: (typeof body.l === "string" ? body.l.toLowerCase().match(/^[a-z]{2,3}/)?.[0] : "") ?? "", screen: screenBucket(Number(body.sw)),
    name: "", label: "", secs: 0, scroll: 0,
  };

  if (type === "pv") {
    row.entry = body.e === 1 || body.e === true ? 1 : 0;
    if (row.entry) {
      const u = (body.u ?? {}) as Record<string, unknown>;
      row.utm_source = slug(u.s, 40); row.utm_medium = slug(u.m, 40); row.utm_campaign = slug(u.c, 60);
      let host = "";
      try { host = typeof body.r === "string" && body.r ? new URL(body.r).hostname.toLowerCase().replace(/^www\./, "").slice(0, 60) : ""; } catch { host = ""; }
      const own = new Set(allowedOrigins(env).map((o) => { try { return new URL(o).hostname.replace(/^www\./, ""); } catch { return ""; } }));
      row.ref_host = own.has(host) ? "" : host;
      row.channel = classify(row.ref_host, row.utm_medium);
    }
  } else if (type === "end") {
    row.secs = intIn(body.s, 0, 3600); row.scroll = intIn(body.g, 0, 100);
  } else {
    const name = typeof body.n === "string" ? body.n.toLowerCase() : "";
    if (!/^[a-z0-9_.-]{1,40}$/.test(name)) return done();
    row.name = name;
    row.label = typeof body.b === "string" ? noControl(body.b.split("?")[0]).trim().slice(0, 80) : "";
  }

  try {
    await env.DB.prepare(
      "INSERT INTO events (ts,vid,type,entry,path,ref_host,channel,utm_source,utm_medium,utm_campaign,country,region,city,org,device,browser,os,lang,screen,name,label,secs,scroll) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    ).bind(row.ts, row.vid, row.type, row.entry, row.path, row.ref_host, row.channel, row.utm_source, row.utm_medium, row.utm_campaign, row.country, row.region, row.city, row.org, row.device, row.browser, row.os, row.lang, row.screen, row.name, row.label, row.secs, row.scroll).run();
  } catch { /* analytics must never break the site */ }
  return done();
}

/** Server-side event (chat usage, leads). Never throws. */
export async function recordServerEvent(env: AnalyticsEnv, e: { type: "chat"; vid: string; name: string; label?: string }): Promise<void> {
  if (!env.DB) return;
  try {
    await env.DB.prepare("INSERT INTO events (ts,vid,type,name,label) VALUES (?,?,?,?,?)").bind(Math.floor(Date.now() / 1000), e.vid, e.type, e.name, (e.label ?? "").slice(0, 40)).run();
  } catch { /* ignore */ }
}

export async function purgeOld(env: AnalyticsEnv): Promise<number> {
  if (!env.DB) return 0;
  const cutoff = Math.floor(Date.now() / 1000) - RETENTION_DAYS * 86400;
  const r = await env.DB.prepare("DELETE FROM events WHERE ts < ?").bind(cutoff).run();
  return Number((r as { meta?: { changes?: number } }).meta?.changes ?? 0);
}

// ----- aggregation -----
const SESS = "WITH p AS (SELECT vid, ts, path, LAG(ts) OVER (PARTITION BY vid ORDER BY ts) AS prev, LEAD(ts) OVER (PARTITION BY vid ORDER BY ts) AS nxt FROM events WHERE type='pv' AND ts>=?1)";
const rows = (r: unknown): Record<string, unknown>[] => ((r as { results?: Record<string, unknown>[] })?.results ?? []);
const one = (r: unknown): Record<string, number> => (rows(r)[0] as Record<string, number>) ?? {};

export interface Dim { k: string; v: number; pv: number }

export async function queryAnalytics(env: AnalyticsEnv, daysIn: number) {
  const days = Math.min(365, Math.max(1, Math.round(daysIn) || 30));
  const now = Math.floor(Date.now() / 1000);
  const since = now - days * 86400;
  const prevSince = since - days * 86400;
  const db = env.DB!;
  const dim = (expr: string, entryOnly = false) =>
    db.prepare(`SELECT ${expr} AS k, COUNT(DISTINCT vid) AS v, COUNT(*) AS pv FROM events WHERE type='pv' AND ts>=?1 ${entryOnly ? "AND entry=1" : ""} AND ${expr}<>'' GROUP BY k ORDER BY v DESC, pv DESC LIMIT 10`).bind(since);
  const stmts = [
    db.prepare("SELECT COUNT(*) AS pv, COUNT(DISTINCT vid) AS visitors FROM events WHERE type='pv' AND ts>=?1").bind(since),
    db.prepare("SELECT COUNT(*) AS pv, COUNT(DISTINCT vid) AS visitors FROM events WHERE type='pv' AND ts>=?1 AND ts<?2").bind(prevSince, since),
    db.prepare(`${SESS} SELECT COALESCE(SUM(CASE WHEN prev IS NULL OR ts-prev>${SESSION_GAP} THEN 1 ELSE 0 END),0) AS n FROM p`).bind(since),
    db.prepare("SELECT COALESCE(SUM(secs),0) AS secs, COUNT(*) AS n, COALESCE(AVG(scroll),0) AS scroll FROM events WHERE type='end' AND ts>=?1").bind(since),
    db.prepare(`SELECT date(ts+${TZ_OFFSET},'unixepoch') AS d, COUNT(*) AS pv, COUNT(DISTINCT vid) AS visitors FROM events WHERE type='pv' AND ts>=?1 GROUP BY d ORDER BY d`).bind(since),
    dim("path"), db.prepare(`${SESS} SELECT path AS k, COUNT(*) AS v, COUNT(*) AS pv FROM p WHERE prev IS NULL OR ts-prev>${SESSION_GAP} GROUP BY path ORDER BY v DESC LIMIT 10`).bind(since),
    db.prepare(`${SESS} SELECT path AS k, COUNT(*) AS v, COUNT(*) AS pv FROM p WHERE nxt IS NULL OR nxt-ts>${SESSION_GAP} GROUP BY path ORDER BY v DESC LIMIT 10`).bind(since),
    dim("channel", true), dim("ref_host", true), dim("CASE WHEN utm_campaign<>'' THEN utm_campaign || ' (' || utm_source || ' / ' || utm_medium || ')' ELSE '' END", true),
    dim("country"), dim("region"), dim("CASE WHEN city<>'' THEN city || ', ' || country ELSE '' END"), dim("org"),
    dim("device"), dim("browser"), dim("os"), dim("lang"), dim("screen"),
    db.prepare("SELECT name AS k, COUNT(DISTINCT vid) AS v, COUNT(*) AS pv FROM events WHERE type='ev' AND ts>=?1 GROUP BY name ORDER BY pv DESC LIMIT 20").bind(since),
    db.prepare("SELECT name || ': ' || label AS k, COUNT(DISTINCT vid) AS v, COUNT(*) AS pv FROM events WHERE type='ev' AND label<>'' AND ts>=?1 GROUP BY name, label ORDER BY pv DESC LIMIT 15").bind(since),
    db.prepare("SELECT COUNT(DISTINCT vid) AS n FROM events WHERE type IN ('pv','end','ev') AND ts>=?1").bind(now - 300),
    db.prepare("SELECT name AS k, COUNT(*) AS pv, COUNT(DISTINCT vid) AS v FROM events WHERE type='chat' AND ts>=?1 GROUP BY name").bind(since),
  ];
  const r = await db.batch(stmts);
  const d = (i: number): Dim[] => rows(r[i]).map((x) => ({ k: String(x.k), v: Number(x.v), pv: Number(x.pv) }));
  const totals = one(r[0]), prev = one(r[1]), sess = one(r[2]), eng = one(r[3]);
  const sessions = Number(sess.n ?? 0);
  return {
    ok: true as const, days, since, live: Number(one(r[22]).n ?? 0),
    totals: {
      pageViews: Number(totals.pv ?? 0), visitors: Number(totals.visitors ?? 0), sessions,
      pagesPerSession: sessions ? Number(totals.pv ?? 0) / sessions : 0,
      activeSecondsPerSession: sessions ? Number(eng.secs ?? 0) / sessions : 0,
      avgScrollPercent: Number(eng.scroll ?? 0), prevPageViews: Number(prev.pv ?? 0), prevVisitors: Number(prev.visitors ?? 0),
    },
    daily: rows(r[4]).map((x) => ({ d: String(x.d), pv: Number(x.pv), visitors: Number(x.visitors) })),
    pages: d(5), entryPages: d(6), exitPages: d(7), channels: d(8), referrers: d(9), campaigns: d(10),
    countries: d(11), regions: d(12), cities: d(13), networks: d(14),
    devices: d(15), browsers: d(16), systems: d(17), languages: d(18), screens: d(19),
    events: d(20), eventLabels: d(21), chat: d(23),
  };
}

// ----- routes -----
const BASE: Record<string, string> = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
const reply = (body: unknown, status: number, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...BASE, "Content-Type": "application/json; charset=utf-8", ...extra } });

export async function handleAnalyticsPublic(request: Request, url: URL, env: AnalyticsEnv): Promise<Response | null> {
  if (url.pathname === "/api/collect") return handleCollect(request, env);
  return null;
}

export async function handleAnalyticsAdmin(request: Request, url: URL, env: AnalyticsEnv, me: string, cors: Record<string, string>): Promise<Response | null> {
  if (url.pathname === "/api/admin/analytics" && request.method === "GET") {
    if (!env.DB) return reply({ ok: false, error: "analytics_not_set_up" }, 503, cors);
    try {
      const data = await queryAnalytics(env, Number(url.searchParams.get("days")) || 30);
      return reply({ ...data, enabled: await analyticsEnabled(env) }, 200, cors);
    } catch {
      return reply({ ok: false, error: "analytics_query_failed" }, 500, cors);
    }
  }
  if (url.pathname === "/api/admin/analytics/settings" && request.method === "PUT") {
    let b: { enabled?: unknown };
    try { b = await request.json(); } catch { return reply({ ok: false, error: "bad_json" }, 400, cors); }
    if (typeof b.enabled !== "boolean") return reply({ ok: false, error: "invalid" }, 400, cors);
    await env.FORMS_KV.put(SETTINGS_KEY, JSON.stringify({ enabled: b.enabled }));
    resetAnalyticsCache();
    await audit(env, me, b.enabled ? "analytics_on" : "analytics_off");
    return reply({ ok: true, enabled: b.enabled }, 200, cors);
  }
  return null;
}
