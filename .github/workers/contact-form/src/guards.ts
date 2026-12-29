/**
 * Shared guards used by the forms, the console API and the reviews API: hashed-IP rate limiting, Turnstile
 * verification, safe JSON reads from KV and the console activity log. No secrets are logged or returned.
 */
import { cleanText } from "../../../shared/site-config";

export interface GuardEnv {
  FORMS_KV: KVNamespace;
  IP_HASH_SALT?: string;
  RATE_LIMIT_PER_HOUR?: string;
  TURNSTILE_SECRET?: string;
}

export async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Fixed-window per-IP limiter using hashed IPs (no raw IPs stored). The default scope keeps the forms' original key
 * format; other scopes (for example the reviews form) get their own counter and their own limit.
 */
export async function rateLimited(ip: string, env: GuardEnv, scope = "", limit?: number): Promise<boolean> {
  const max = limit ?? (Number(env.RATE_LIMIT_PER_HOUR) || 5);
  const hour = Math.floor(Date.now() / 3_600_000);
  const hashed = (await sha256Hex((env.IP_HASH_SALT ?? "") + ip)).slice(0, 32);
  const key = scope ? `rl:${scope}:${hour}:${hashed}` : `rl:${hour}:${hashed}`;
  const current = Number((await env.FORMS_KV.get(key)) ?? "0");
  if (current >= max) return true;
  await env.FORMS_KV.put(key, String(current + 1), { expirationTtl: 3700 });
  return false;
}

export async function verifyTurnstile(token: string, ip: string, env: GuardEnv): Promise<boolean> {
  const body = new FormData();
  body.append("secret", env.TURNSTILE_SECRET ?? "");
  body.append("response", token);
  body.append("remoteip", ip);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
    const out = (await res.json()) as { success?: boolean };
    return out.success === true;
  } catch {
    return false;
  }
}

export async function readJson<T>(key: string, env: { FORMS_KV: KVNamespace }): Promise<T | null> {
  const raw = await env.FORMS_KV.get(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export interface AuditEntry { at: string; by: string; action: string; detail: string }
const MAX_AUDIT = 100;

/** Append-only activity log (newest first). Best effort: a failed log write never blocks the change itself. */
export async function audit(env: { FORMS_KV: KVNamespace }, by: string, action: string, detail = ""): Promise<void> {
  try {
    const log = (await readJson<AuditEntry[]>("cfg:audit", env)) ?? [];
    log.unshift({ at: new Date().toISOString(), by: cleanText(by, 120), action, detail: cleanText(detail, 160) });
    await env.FORMS_KV.put("cfg:audit", JSON.stringify(log.slice(0, MAX_AUDIT)));
  } catch { /* ignore */ }
}

export const randomHex = (bytes: number): string => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
