/**
 * Search visibility helpers for the console.
 *
 *  POST /api/admin/indexnow   { urls: string[] }   tells Bing, Yandex and the other IndexNow search engines that pages are new or changed
 *
 * IndexNow proves ownership with a key file on the site (public/<key>.txt, the same text as the key). The key is public by design.
 * Google does not take part in IndexNow: it learns about pages from the sitemap you submit in Search Console.
 * Limits: only our own https URLs, at most 200 per call, one call per 10 minutes.
 */
import { audit, readJson, type GuardEnv } from "./guards";

export const INDEXNOW_KEY = "26568ed0e6d41e9e6b6b30d5edc7f38c";
const HOST = "tophcomm.systems";
const LAST_KEY = "ix:last";

const reply = (body: unknown, status: number, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra } });

export function cleanUrls(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const out = new Set<string>();
  for (const u of input.slice(0, 400)) {
    if (typeof u !== "string" || u.length > 200) continue;
    let p: URL;
    try { p = new URL(u); } catch { continue; }
    if (p.protocol !== "https:" || p.hostname !== HOST || p.username || p.password || p.port) continue;
    out.add(`https://${HOST}${p.pathname}${p.search}`);
    if (out.size >= 200) break;
  }
  return [...out];
}

export async function handleGrowthAdmin(request: Request, url: URL, env: GuardEnv, me: string, cors: Record<string, string>): Promise<Response | null> {
  if (url.pathname !== "/api/admin/indexnow") return null;
  if (request.method !== "POST") return reply({ ok: false, error: "method" }, 405, cors);
  const raw = await request.text();
  if (raw.length > 60_000) return reply({ ok: false, error: "too_large" }, 413, cors);
  let body: { urls?: unknown } = {};
  try { body = JSON.parse(raw); } catch { return reply({ ok: false, error: "bad_json" }, 400, cors); }
  const urls = cleanUrls(body.urls);
  if (urls.length === 0) return reply({ ok: false, error: "no_urls" }, 400, cors);

  const last = await readJson<{ at: number }>(LAST_KEY, env);
  if (last && Date.now() - last.at < 600_000) return reply({ ok: false, error: "wait", retryInSeconds: Math.ceil((600_000 - (Date.now() - last.at)) / 1000) }, 429, cors);
  await env.FORMS_KV.put(LAST_KEY, JSON.stringify({ at: Date.now() }), { expirationTtl: 3600 });

  let status = 0;
  try {
    const res = await fetch("https://api.indexnow.org/IndexNow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: HOST, key: INDEXNOW_KEY, keyLocation: `https://${HOST}/${INDEXNOW_KEY}.txt`, urlList: urls }),
    });
    status = res.status;
  } catch { status = 0; }
  await audit(env, me, "indexnow", `${urls.length} urls, status ${status}`);
  return reply({ ok: status === 200 || status === 202, status, count: urls.length }, 200, cors);
}
