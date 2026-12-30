import { call } from "./api";

export interface FuStep { day: number; subject: string; body: string }
export interface FuTemplate { enabled: boolean; subject: string; body: string }
export interface FuSettings {
  enabled: boolean;
  fromName: string;
  fromAddress: string;
  replyTo: string;
  autoReply: FuTemplate;
  bookingConfirm: FuTemplate;
  sequence: { enabled: boolean; steps: FuStep[] };
}
export interface FuPerson { id: string; email: string; name: string; step: number; due: string; fails: number }
export interface FuLog { at: string; kind: string; to: string; code: string }
export interface FuState { settings: FuSettings; defaults: FuSettings; ready: boolean; today: { sent: number; cap: number; log: FuLog[] }; waiting: number; people: FuPerson[] }
export type LoadedFollow = { ok: true; state: FuState } | { ok: false; message: string };

export async function loadFollowUps(): Promise<LoadedFollow> {
  const { status, json } = await call("/followups");
  if (status === 401 || status === 403 || status === 0) return { ok: false, message: "Your sign-in has expired. Sign in again, then reopen this tab." };
  if (status !== 200 || !json?.ok) return { ok: false, message: `The server answered ${status}. If this is the first time, run SETUP-ALL.bat so the Worker has the follow-up emails.` };
  return {
    ok: true,
    state: { settings: json.settings, defaults: json.defaults, ready: !!json.ready, today: json.today ?? { sent: 0, cap: 60, log: [] }, waiting: Number(json.waiting) || 0, people: Array.isArray(json.people) ? json.people : [] },
  };
}
const send = (method: string, path: string, body: unknown) => call(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
export async function saveFollowSettings(s: FuSettings): Promise<FuSettings | null> {
  const { json } = await send("PUT", "/followups/settings", s);
  return json?.ok ? json.settings : null;
}
export async function testFollow(which: "autoReply" | "bookingConfirm" | "step", index?: number): Promise<{ ok: boolean; code?: string; to?: string; error?: string }> {
  const { json } = await send("POST", "/followups/test", { which, index });
  return json ?? { ok: false, error: "no_answer" };
}
export async function removeFollowPerson(id: string): Promise<boolean> {
  return !!(await send("POST", "/followups/remove", { id })).json?.ok;
}
