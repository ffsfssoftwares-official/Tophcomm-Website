import { ENV } from "@/config";
import { sanitizeConfig, type Issue, type SiteConfig } from "../../shared/site-config";

export interface MediaItem { id: string; type: string; size: number; name: string; at: string }
export interface HistoryEntry { version: number; at: string; by: string }
export interface ActivityEntry { at: string; by: string; action: string; detail: string }
export interface ConsoleState { me: string; draft: SiteConfig; published: SiteConfig; history: HistoryEntry[]; media: MediaItem[]; activity: ActivityEntry[] }

export type LoadResult =
  | { kind: "ok"; state: ConsoleState }
  | { kind: "signed-out" }
  | { kind: "not-configured" }
  | { kind: "error"; message: string };

const base = () => `${ENV.formsEndpoint}/api/admin`;
export const loginUrl = () => `${base()}/login`;

export async function call(path: string, init: RequestInit = {}): Promise<{ status: number; json: any }> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const headers: Record<string, string> = { ...(init.headers as Record<string, string> | undefined) };
  if (init.method && init.method !== "GET") headers["X-Console"] = "1";
  try {
    const res = await fetch(`${base()}${path}`, { ...init, headers, credentials: "include", cache: "no-store", redirect: "manual" });
    // Cloudflare Access answers an unauthenticated browser with a redirect; with redirect: "manual" that is an opaque response.
    if (res.type === "opaqueredirect") return { status: 401, json: null };
    let json: unknown = null;
    try { json = await res.json(); } catch { /* not JSON */ }
    return { status: res.status, json };
  } catch {
    // A network error is what a browser reports when Access redirects a cross-origin request to its login page.
    return { status: 0, json: null };
  }
}

export async function loadState(): Promise<LoadResult> {
  const { status, json } = await call("/state");
  if (status === 503 && json?.error === "access_not_configured") return { kind: "not-configured" };
  if (status === 401 || status === 403 || status === 0) return { kind: "signed-out" };
  if (status !== 200 || !json?.ok) return { kind: "error", message: `The server answered ${status}.` };
  return {
    kind: "ok",
    state: {
      me: String(json.me ?? ""),
      draft: sanitizeConfig(json.draft).config,
      published: sanitizeConfig(json.published).config,
      history: Array.isArray(json.history) ? json.history : [],
      media: Array.isArray(json.media) ? json.media : [],
      activity: Array.isArray(json.activity) ? json.activity.slice(0, 30) : [],
    },
  };
}

export async function saveDraft(cfg: SiteConfig): Promise<{ ok: true; draft: SiteConfig; issues: Issue[] } | { ok: false; message: string }> {
  const { status, json } = await call("/draft", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cfg) });
  if (status === 200 && json?.ok) return { ok: true, draft: sanitizeConfig(json.draft).config, issues: json.issues ?? [] };
  return { ok: false, message: status === 413 ? "The settings are too large to save." : status === 401 || status === 0 ? "You are signed out. Sign in again." : "Could not save. Try again." };
}

export async function publish(): Promise<{ ok: true; version: number } | { ok: false; message: string }> {
  const { status, json } = await call("/publish", { method: "POST" });
  if (status === 200 && json?.ok) return { ok: true, version: json.version };
  return { ok: false, message: status === 409 ? "Save a draft first." : "Could not publish. Try again." };
}

export async function rollback(version: number): Promise<{ ok: true; version: number } | { ok: false; message: string }> {
  const { status, json } = await call("/rollback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ version }) });
  if (status === 200 && json?.ok) return { ok: true, version: json.version };
  return { ok: false, message: "Could not restore that version." };
}

export async function uploadImage(file: File): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  if (file.size > 1_500_000) return { ok: false, message: "That image is over 1.5 MB. Resize it and try again." };
  const { status, json } = await call("/media", { method: "POST", headers: { "Content-Type": file.type || "application/octet-stream", "X-File-Name": encodeURIComponent(file.name) }, body: file });
  if (status === 200 && json?.ok) return { ok: true, id: json.id };
  if (status === 415) return { ok: false, message: "Use a PNG, JPEG or WebP image." };
  if (status === 409) return { ok: false, message: "The media library is full. Delete an image first." };
  return { ok: false, message: "Upload failed. Try again." };
}

export async function deleteImage(id: string): Promise<boolean> {
  const { status, json } = await call(`/media/${id}`, { method: "DELETE" });
  return status === 200 && Boolean(json?.ok);
}
