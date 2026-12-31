import { call } from "./api";

export interface FlowOption { id: string; label: string; answer: string; afterHours: string; topic: string; next: string; handoff: boolean }
export interface FlowQuestion { id: string; text: string; options: FlowOption[] }
export interface FlowSettings { enabled: boolean; intro: string; questions: FlowQuestion[] }
export interface FlowState { settings: FlowSettings; topics: string[]; limits: { questions: number; options: number }; now: { manila: string; closed: boolean; rule: string | null } }
export type LoadedFlow = { ok: true; state: FlowState } | { ok: false; message: string };

export async function loadFlow(): Promise<LoadedFlow> {
  const { status, json } = await call("/flow");
  if (status === 401 || status === 403 || status === 0) return { ok: false, message: "Your sign-in has expired. Sign in again, then reopen this tab." };
  if (status !== 200 || !json?.ok) return { ok: false, message: `The server answered ${status}. Run SETUP-ALL.bat so the Worker has the guided questions.` };
  return { ok: true, state: { settings: json.settings, topics: json.topics ?? [], limits: json.limits ?? { questions: 8, options: 6 }, now: json.now ?? { manila: "", closed: false, rule: null } } };
}
export async function saveFlow(s: FlowSettings): Promise<FlowSettings | null> {
  const { json } = await call("/flow", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(s) });
  return json?.ok ? json.settings : null;
}
