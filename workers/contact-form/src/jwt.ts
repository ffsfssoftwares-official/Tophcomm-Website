/**
 * Verifies the Cloudflare Access JWT (header Cf-Access-Jwt-Assertion) inside the Worker, so the admin API stays protected
 * even if the Access application is misconfigured. Fails closed: with no team domain, audience or admin list it refuses.
 */
export interface AccessEnv {
  ACCESS_TEAM_DOMAIN?: string; // e.g. tophcomm.cloudflareaccess.com
  ACCESS_AUD?: string; // the Access application's AUD tag
  ADMIN_EMAILS?: string; // comma separated allow-list
}

export type AuthResult = { ok: true; email: string } | { ok: false; reason: "not_configured" | "unauthorized" };

const TEAM_RE = /^[a-z0-9-]{1,63}\.cloudflareaccess\.com$/i;
const SKEW_S = 60;

let jwksCache: { at: number; domain: string; keys: Record<string, JsonWebKey> } | null = null;
let lastRefetch = 0;

function b64urlToBytes(s: string): Uint8Array {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
const decodeJson = (s: string): Record<string, unknown> => JSON.parse(new TextDecoder().decode(b64urlToBytes(s)));

async function getKeys(domain: string, kid: string, now: number): Promise<JsonWebKey | null> {
  const fresh = jwksCache && jwksCache.domain === domain && now - jwksCache.at < 10 * 60_000;
  if (fresh && jwksCache!.keys[kid]) return jwksCache!.keys[kid];
  // Unknown kid or stale cache: refetch, but at most once a minute.
  if (fresh && now - lastRefetch < 60_000) return null;
  lastRefetch = now;
  try {
    const res = await fetch(`https://${domain}/cdn-cgi/access/certs`);
    if (!res.ok) return null;
    const body = (await res.json()) as { keys?: (JsonWebKey & { kid?: string })[] };
    const keys: Record<string, JsonWebKey> = {};
    for (const k of body.keys ?? []) if (k.kid && k.kty === "RSA") keys[k.kid] = k;
    jwksCache = { at: now, domain, keys };
    return keys[kid] ?? null;
  } catch {
    return null;
  }
}

export async function authenticate(request: Request, env: AccessEnv, now = Date.now()): Promise<AuthResult> {
  const domain = (env.ACCESS_TEAM_DOMAIN ?? "").trim().toLowerCase();
  const aud = (env.ACCESS_AUD ?? "").trim();
  const admins = (env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (!TEAM_RE.test(domain) || !aud || admins.length === 0) return { ok: false, reason: "not_configured" };

  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  const deny: AuthResult = { ok: false, reason: "unauthorized" };
  if (!token) return deny;
  const parts = token.split(".");
  if (parts.length !== 3) return deny;
  try {
    const header = decodeJson(parts[0]);
    const payload = decodeJson(parts[1]);
    if (header.alg !== "RS256" || typeof header.kid !== "string") return deny;
    const jwk = await getKeys(domain, header.kid, now);
    if (!jwk) return deny;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlToBytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    if (!valid) return deny;

    const nowS = Math.floor(now / 1000);
    if (typeof payload.exp !== "number" || payload.exp + SKEW_S < nowS) return deny;
    if (typeof payload.nbf === "number" && payload.nbf - SKEW_S > nowS) return deny;
    if (payload.iss !== `https://${domain}`) return deny;
    const audClaim = payload.aud;
    if (!(Array.isArray(audClaim) ? audClaim.includes(aud) : audClaim === aud)) return deny;
    const email = typeof payload.email === "string" ? payload.email.toLowerCase() : "";
    if (!email || !admins.includes(email)) return deny;
    return { ok: true, email };
  } catch {
    return deny;
  }
}
