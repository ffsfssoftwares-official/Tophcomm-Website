import { call } from "./api";

export interface AdminReview {
  id: string; kind: "company" | "individual"; label: string; name: string; role: string; company: string; rating: number; text: string;
  status: "pending" | "approved" | "rejected"; createdAt: string; decidedAt?: string; decidedBy?: string; sourceLabel: string; sourceUrl: string;
}
export interface AdminInvite { token: string; label: string; kind: "company" | "individual"; createdAt: string; expiresAt: string; used: boolean }
export interface ReviewSettingsT { pageEnabled: boolean; tabEnabled: boolean; links: { label: string; url: string }[] }
export interface ReviewStats { count: number; average: number; distribution: number[]; pending: number; rejected: number; invitesOpen: number }
export interface ReviewsAdminState { settings: ReviewSettingsT; items: AdminReview[]; invites: AdminInvite[]; stats: ReviewStats }

export type Loaded = { ok: true; state: ReviewsAdminState } | { ok: false; message: string };

export async function loadReviewsAdmin(): Promise<Loaded> {
  const { status, json } = await call("/reviews");
  if (status === 401 || status === 403 || status === 0) return { ok: false, message: "Your sign-in has expired. Sign in again, then reopen this tab." };
  if (status !== 200 || !json?.ok) return { ok: false, message: `The server answered ${status}.` };
  return {
    ok: true,
    state: {
      settings: { pageEnabled: json.settings?.pageEnabled !== false, tabEnabled: json.settings?.tabEnabled !== false, links: Array.isArray(json.settings?.links) ? json.settings.links : [] },
      items: Array.isArray(json.items) ? json.items : [],
      invites: Array.isArray(json.invites) ? json.invites : [],
      stats: { count: 0, average: 0, distribution: [0, 0, 0, 0, 0], pending: 0, rejected: 0, invitesOpen: 0, ...(json.stats ?? {}) },
    },
  };
}

const send = (method: string, path: string, body: unknown) =>
  call(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export async function createInvites(kind: "company" | "individual", labels: string[]): Promise<{ ok: boolean; invites: { token: string; label: string; kind: string; expiresAt: string }[]; error?: string }> {
  const { json } = await send("POST", "/reviews/invite", { kind, labels });
  return json?.ok ? { ok: true, invites: json.invites ?? [] } : { ok: false, invites: [], error: String(json?.error ?? "failed") };
}
export async function revokeInvite(token: string): Promise<boolean> {
  return !!(await send("POST", "/reviews/invite/revoke", { token })).json?.ok;
}
export async function decide(id: string, action: "approve" | "reject" | "unapprove" | "delete", source?: { sourceUrl: string; sourceLabel: string }): Promise<boolean> {
  return !!(await send("POST", "/reviews/decide", { id, action, ...(source ?? {}) })).json?.ok;
}
export async function saveSettings(s: ReviewSettingsT): Promise<ReviewSettingsT | null> {
  const { json } = await send("PUT", "/reviews/settings", s);
  return json?.ok ? json.settings : null;
}
