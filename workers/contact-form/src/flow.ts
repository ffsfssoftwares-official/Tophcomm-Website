/**
 * Guided questions for the Toph chat ("quick questions"), editable in Console > AI employee.
 *
 * Each question has up to 6 answer buttons. A button can show a ready answer, a different answer for after hours, jump to another
 * question, or hand the visitor over to the contact form with a topic already chosen. That topic is the same one the "Topic reply"
 * rules in Console > Follow-ups match on, so the answer the visitor sees and the email they get afterwards stay consistent.
 *
 *  GET  /api/chat/flow          public: the questions with today's answers already chosen (after-hours or away wording, times filled in)
 *  GET  /api/admin/flow         settings, the current Philippine time and which reply rule applies right now
 *  PUT  /api/admin/flow         save settings (switch, intro, questions, buttons, answers)
 *
 * Safety: all text is plain text, length-capped and stripped of control characters; it is rendered by the site as text with safe links
 * only. Visitors send nothing to this endpoint. Topics must be one of the site's form topics and "next" must name a real question.
 */
import { cleanText } from "../../../shared/site-config";
import { audit, readJson } from "./guards";
import { allowedOrigins, type AnalyticsEnv } from "./analytics";
import { getSettings as getFollowSettings, manilaStamp, nextOpenMs, ruleMatches, type FollowEnv, type Rule } from "./followups";

export interface FlowEnv extends FollowEnv, AnalyticsEnv {}
export interface FlowOption { id: string; label: string; answer: string; afterHours: string; topic: string; next: string; handoff: boolean }
export interface FlowQuestion { id: string; text: string; options: FlowOption[] }
export interface FlowSettings { enabled: boolean; intro: string; questions: FlowQuestion[] }

export const FORM_TOPICS = ["General enquiry", "Services", "Products & demo", "Partnerships", "Support", "Security report"] as const;
const KEY = "ai:flow";
const MAX_Q = 8;
const MAX_O = 6;

const reply = (body: unknown, status: number, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra } });
const one = (s: unknown, max: number) => cleanText(String(s ?? ""), max).replace(/[\r\n]+/g, " ").trim();
const block = (s: unknown, max: number) => String(s ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202e\u2028\u2029]/g, "").trim().slice(0, max);
const slug = (s: unknown, fallback: string) => String(s ?? "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 24) || fallback;

export const DEFAULT_FLOW: FlowSettings = {
  enabled: true,
  intro: "Pick a topic and I will point you the right way, or just type your question.",
  questions: [
    {
      id: "start",
      text: "What would you like help with?",
      options: [
        { id: "services", label: "Our services", answer: "We help with telecom infrastructure, network deployment, enterprise software, ERP, cybersecurity advisory and project management. The Services pages explain each one: /services", afterHours: "", topic: "Services", next: "", handoff: false },
        { id: "products", label: "FS Software products", answer: "FS ERP and its modules (project costing, procurement, inventory, accounting, document control and reporting) are built for construction and architecture firms. See /products", afterHours: "", topic: "Products & demo", next: "", handoff: false },
        { id: "talk", label: "Talk to the team", answer: "Happy to connect you. Send us a message and a person will reply by email.", afterHours: "Our team is offline right now and is back {{nextOpen}}. Send a message now and it will be waiting for them.", topic: "General enquiry", next: "", handoff: true },
        { id: "support", label: "I need support", answer: "Tell us what is not working and we will look into it. Please include the product and what you see on screen.", afterHours: "Support is closed right now and reopens {{nextOpen}}. Send the details now and we will pick them up first.", topic: "Support", next: "", handoff: true },
        { id: "security", label: "Report a security issue", answer: "Thank you for telling us. Please use our security page for the safe way to report it: /security", afterHours: "", topic: "Security report", next: "", handoff: false },
      ],
    },
  ],
};

function cleanOption(raw: unknown, i: number, ids: Set<string>, used: Set<string>): FlowOption | null {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const label = one(o.label, 60);
  const answer = block(o.answer, 700);
  const handoff = o.handoff === true;
  if (!label || (!answer && !handoff && !String(o.next ?? ""))) return null;
  let id = slug(o.id, `o${i + 1}`);
  while (used.has(id)) id = `${id.slice(0, 20)}${i + 1}`;
  used.add(id);
  const topic = FORM_TOPICS.find((t) => t === o.topic) ?? "";
  const next = ids.has(String(o.next ?? "")) ? String(o.next) : "";
  return { id, label, answer, afterHours: block(o.afterHours, 700), topic, next, handoff };
}

export function cleanFlow(raw: unknown): FlowSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const list = Array.isArray(r.questions) ? r.questions.slice(0, MAX_Q) : [];
  // Two passes: ids first, so a button can point at a question defined later in the list.
  const ids = new Set<string>();
  const seen = new Set<string>();
  const questionIds = list.map((q, i) => {
    let id = slug((q as Record<string, unknown>)?.id, `q${i + 1}`);
    while (seen.has(id)) id = `${id.slice(0, 20)}${i + 1}`;
    seen.add(id);
    return id;
  });
  questionIds.forEach((id) => ids.add(id));
  const questions: FlowQuestion[] = [];
  list.forEach((q, i) => {
    const o = (q && typeof q === "object" ? q : {}) as Record<string, unknown>;
    const text = one(o.text, 200);
    const used = new Set<string>();
    const options = (Array.isArray(o.options) ? o.options.slice(0, MAX_O) : []).map((x, j) => cleanOption(x, j, ids, used)).filter((x): x is FlowOption => x !== null);
    if (!text || options.length === 0) return;
    questions.push({ id: questionIds[i], text, options });
  });
  // A button must never point at a question that was dropped for being empty.
  const kept = new Set(questions.map((q) => q.id));
  for (const q of questions) for (const op of q.options) if (op.next && !kept.has(op.next)) op.next = "";
  return {
    enabled: typeof r.enabled === "boolean" ? r.enabled : DEFAULT_FLOW.enabled,
    intro: one(r.intro, 200),
    questions,
  };
}

export async function getFlow(env: { FORMS_KV: KVNamespace }): Promise<FlowSettings> {
  const raw = await readJson<unknown>(KEY, env);
  return raw ? cleanFlow(raw) : DEFAULT_FLOW;
}

/** The rule that makes "now" count as closed: an away notice first, then the weekly opening hours. */
export function closedRule(rules: Rule[], ms: number): Rule | null {
  return rules.find((r) => r.kind === "away" && ruleMatches(r, "contact", "", ms))
    ?? rules.find((r) => r.kind === "hours" && ruleMatches(r, "contact", "", ms))
    ?? null;
}

function fill(text: string, r: Rule | null, ms: number): string {
  let nextOpen = "";
  let backOn = "";
  if (r?.kind === "hours") { const n = nextOpenMs(r, ms); nextOpen = n ? manilaStamp(n) : ""; }
  if (r?.kind === "away") {
    const [d, t] = r.to.split("T");
    const parts = d && t ? d.split("-").map(Number) : [];
    if (parts.length === 3) { const stamp = Date.UTC(parts[0], parts[1] - 1, parts[2], Number(t.slice(0, 2)), Number(t.slice(3, 5))) - 8 * 3_600_000; backOn = manilaStamp(stamp); nextOpen = backOn; }
  }
  return text.replace(/\{\{\s*nextOpen\s*\}\}/g, nextOpen || "on the next working day").replace(/\{\{\s*backOn\s*\}\}/g, backOn || "soon");
}

/** What the visitor's chat receives: every answer already resolved for the current time. */
export function resolveFlow(f: FlowSettings, rules: Rule[], ms: number) {
  const closed = closedRule(rules, ms);
  return {
    closed: closed !== null,
    intro: f.intro,
    questions: f.questions.map((q) => ({
      id: q.id,
      text: q.text,
      options: q.options.map((o) => ({
        id: o.id,
        label: o.label,
        answer: fill(closed && o.afterHours ? o.afterHours : o.answer, closed, ms),
        topic: o.topic,
        next: o.next,
        handoff: o.handoff,
      })),
    })),
  };
}

export async function handleFlowPublic(request: Request, url: URL, env: FlowEnv): Promise<Response | null> {
  if (url.pathname !== "/api/chat/flow") return null;
  const origin = request.headers.get("Origin");
  const originOk = !!origin && allowedOrigins(env).includes(origin);
  const cors: Record<string, string> = { Vary: "Origin", "Access-Control-Allow-Origin": originOk ? origin! : "*" };
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...cors, "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Max-Age": "600" } });
  if (request.method !== "GET") return reply({ ok: false }, 405, cors);
  const f = await getFlow(env);
  if (!f.enabled || f.questions.length === 0) return reply({ ok: true, enabled: false }, 200, { ...cors, "Cache-Control": "public, max-age=60" });
  const rules = (await getFollowSettings(env)).rules;
  // Cached for a short time only, so a change of opening hours shows within a minute.
  return reply({ ok: true, enabled: true, ...resolveFlow(f, rules, Date.now()) }, 200, { ...cors, "Cache-Control": "public, max-age=60" });
}

export async function handleFlowAdmin(request: Request, url: URL, env: FlowEnv, me: string, cors: Record<string, string>): Promise<Response | null> {
  if (url.pathname !== "/api/admin/flow") return null;
  if (request.method === "GET") {
    const s = await getFlow(env);
    const fs = await getFollowSettings(env);
    const ms = Date.now();
    const closed = closedRule(fs.rules, ms);
    return reply({ ok: true, settings: s, topics: FORM_TOPICS, limits: { questions: MAX_Q, options: MAX_O }, now: { manila: manilaStamp(ms), closed: closed !== null, rule: closed?.label ?? null } }, 200, cors);
  }
  if (request.method === "PUT") {
    const raw = await request.text();
    if (raw.length > 80_000) return reply({ ok: false, error: "too_large" }, 413, cors);
    let body: unknown;
    try { body = JSON.parse(raw); } catch { return reply({ ok: false, error: "bad_json" }, 400, cors); }
    const s = cleanFlow(body);
    await env.FORMS_KV.put(KEY, JSON.stringify(s));
    await audit(env, me, s.enabled ? "flow_saved_on" : "flow_saved_off", `${s.questions.length} questions`);
    return reply({ ok: true, settings: s }, 200, cors);
  }
  return reply({ ok: false }, 405, cors);
}
