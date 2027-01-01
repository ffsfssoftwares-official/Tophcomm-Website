import { call } from "./api";

export interface Dim { k: string; v: number; pv: number }
export interface Insights {
  days: number; enabled: boolean; live: number;
  totals: { pageViews: number; visitors: number; sessions: number; pagesPerSession: number; activeSecondsPerSession: number; avgScrollPercent: number; prevPageViews: number; prevVisitors: number };
  daily: { d: string; pv: number; visitors: number }[];
  pages: Dim[]; entryPages: Dim[]; exitPages: Dim[]; channels: Dim[]; referrers: Dim[]; campaigns: Dim[];
  countries: Dim[]; regions: Dim[]; cities: Dim[]; networks: Dim[]; devices: Dim[]; browsers: Dim[]; systems: Dim[]; languages: Dim[]; screens: Dim[];
  events: Dim[]; eventLabels: Dim[]; chat: Dim[];
}
export type InsightsResult = { ok: true; data: Insights } | { ok: false; message: string; notSetUp?: boolean };

const arr = (v: unknown): Dim[] => (Array.isArray(v) ? v.map((x) => ({ k: String(x?.k ?? ""), v: Number(x?.v) || 0, pv: Number(x?.pv) || 0 })) : []);
const num = (v: unknown) => Number(v) || 0;

export async function loadInsights(days: number): Promise<InsightsResult> {
  const { status, json } = await call(`/analytics?days=${days}`);
  if (status === 401 || status === 403 || status === 0) return { ok: false, message: "Your sign-in has expired. Sign in again, then reopen this tab." };
  if (status === 503 && json?.error === "analytics_not_set_up") return { ok: false, notSetUp: true, message: "Analytics is not set up yet." };
  if (status !== 200 || !json?.ok) return { ok: false, message: `The server answered ${status}.` };
  const t = json.totals ?? {};
  return {
    ok: true,
    data: {
      days: num(json.days), enabled: json.enabled !== false, live: num(json.live),
      totals: { pageViews: num(t.pageViews), visitors: num(t.visitors), sessions: num(t.sessions), pagesPerSession: num(t.pagesPerSession), activeSecondsPerSession: num(t.activeSecondsPerSession), avgScrollPercent: num(t.avgScrollPercent), prevPageViews: num(t.prevPageViews), prevVisitors: num(t.prevVisitors) },
      daily: Array.isArray(json.daily) ? json.daily.map((x: { d: unknown; pv: unknown; visitors: unknown }) => ({ d: String(x.d), pv: num(x.pv), visitors: num(x.visitors) })) : [],
      pages: arr(json.pages), entryPages: arr(json.entryPages), exitPages: arr(json.exitPages), channels: arr(json.channels), referrers: arr(json.referrers), campaigns: arr(json.campaigns),
      countries: arr(json.countries), regions: arr(json.regions), cities: arr(json.cities), networks: arr(json.networks), devices: arr(json.devices), browsers: arr(json.browsers),
      systems: arr(json.systems), languages: arr(json.languages), screens: arr(json.screens), events: arr(json.events), eventLabels: arr(json.eventLabels), chat: arr(json.chat),
    },
  };
}

export async function setAnalyticsEnabled(enabled: boolean): Promise<boolean> {
  const { json } = await call("/analytics/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled }) });
  return !!json?.ok;
}

// ----- AI employee -----
export interface AiSettings { enabled: boolean; name: string; greeting: string; prompts: string[]; tone: "professional" | "friendly" | "concise"; knowledge: string; dailyCap: number; hourlyCap: number; model: string }
export interface AiState {
  settings: AiSettings;
  ready: { brain: boolean; claude: boolean; workersAi: boolean; database: boolean; mail: boolean };
  defaultModel: string;
  usage: { today: number; week: number; sessions: number; leads: number };
}
export async function loadAi(): Promise<{ ok: true; state: AiState } | { ok: false; message: string }> {
  const { status, json } = await call("/ai");
  if (status === 401 || status === 403 || status === 0) return { ok: false, message: "Your sign-in has expired. Sign in again, then reopen this tab." };
  if (status !== 200 || !json?.ok) return { ok: false, message: `The server answered ${status}.` };
  const s = json.settings ?? {};
  return {
    ok: true,
    state: {
      settings: {
        enabled: s.enabled !== false, name: String(s.name ?? "Toph"), greeting: String(s.greeting ?? ""), prompts: Array.isArray(s.prompts) ? s.prompts.map(String) : [],
        tone: s.tone === "friendly" || s.tone === "concise" ? s.tone : "professional", knowledge: String(s.knowledge ?? ""), dailyCap: num(s.dailyCap) || 400, hourlyCap: num(s.hourlyCap) || 30, model: String(s.model ?? ""),
      },
      ready: { brain: !!json.ready?.brain, claude: !!json.ready?.claude, workersAi: !!json.ready?.workersAi, database: !!json.ready?.database, mail: !!json.ready?.mail },
      defaultModel: String(json.defaultModel ?? ""),
      usage: { today: num(json.usage?.today), week: num(json.usage?.week), sessions: num(json.usage?.sessions), leads: num(json.usage?.leads) },
    },
  };
}
export async function saveAi(s: AiSettings): Promise<AiSettings | null> {
  const { json } = await call("/ai", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(s) });
  return json?.ok ? (json.settings as AiSettings) : null;
}
export async function testAi(message: string): Promise<{ ok: true; reply: string; handoff: boolean; provider: string; ms: number } | { ok: false; error: string }> {
  const { json } = await call("/ai/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message }) });
  return json?.ok ? { ok: true, reply: String(json.reply), handoff: json.handoff === true, provider: String(json.provider ?? ""), ms: num(json.ms) } : { ok: false, error: String(json?.error ?? "failed") };
}
