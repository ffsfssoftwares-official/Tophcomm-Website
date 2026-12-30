import { call } from "./api";

export interface PingResult { ok: boolean; status?: number; count?: number; error?: string; retryInSeconds?: number }

/** Reads the site's own sitemap (same origin as the console) and returns its page addresses. */
export async function sitemapUrls(): Promise<string[]> {
  try {
    const res = await fetch("/sitemap.xml", { cache: "no-store" });
    if (!res.ok) return [];
    const xml = await res.text();
    return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]).slice(0, 200);
  } catch {
    return [];
  }
}

export async function pingIndexNow(urls: string[]): Promise<PingResult> {
  const { status, json } = await call("/indexnow", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ urls }) });
  if (status === 401 || status === 403 || status === 0) return { ok: false, error: "signin" };
  return json ?? { ok: false, error: "no_answer" };
}
