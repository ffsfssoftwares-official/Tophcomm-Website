/**
 * Follow-ups: an instant auto-reply, a booking confirmation and an opt-in nurture sequence, all editable in Console > Follow-ups.
 *
 * Why Resend: Cloudflare's free mail route can only deliver to addresses you have verified, so mail to a visitor goes through
 * Resend (RESEND_API_KEY, a Worker secret). Without that key nothing here sends and the rest of the site is unaffected.
 *
 *  GET  /api/unsub?e=..&t=..                public: shows a confirm button          (linked from every sequence email)
 *  POST /api/unsub?e=..&t=..                public: unsubscribes (also the RFC 8058 one-click request mail apps send)
 *  --- admin (Cloudflare Access, same checks as the rest of the console) ---
 *  GET  /api/admin/followups                settings, status, today's sends, people waiting
 *  PUT  /api/admin/followups/settings       templates, sender, switches
 *  POST /api/admin/followups/test           { which, index? } sends one test to the signed-in administrator only
 *  POST /api/admin/followups/remove         { id } removes one person from the sequence
 *
 * Rules the code enforces:
 *  - The auto-reply and booking confirmation answer something the visitor just did. The sequence needs the visitor to tick the
 *    optional "send me follow-ups" box; ticking it again after unsubscribing counts as a new request.
 *  - Every sequence email carries a signed unsubscribe link and the List-Unsubscribe headers. Unsubscribing deletes the person's
 *    record and keeps only a one-way hash so they are not enrolled again by mistake.
 *  - One auto-reply per address per 24 hours, a daily cap for the whole site, and a per-run cap in the daily job.
 *  - Visitor text never reaches the template except a sanitised first name, so a form cannot be used to put links in our mail.
 *  - A record is deleted when its sequence finishes, after 3 failed sends, or after 120 days at the latest.
 */
import { cleanText } from "../../../shared/site-config";
import { audit, readJson, sha256Hex, type GuardEnv } from "./guards";
import { rateLimited } from "./guards";
import type { MailEnv } from "./mail";

export interface FollowEnv extends GuardEnv, MailEnv {
  ALLOWED_ORIGINS: string;
  SEQ_DAILY_CAP?: string;
  SEQ_RUN_CAP?: string;
}

export interface Step { day: number; subject: string; body: string }
export interface Template { enabled: boolean; subject: string; body: string }
export type RuleKind = "away" | "hours" | "topic";
/**
 * A reply rule picks WHICH wording the instant reply uses. The first enabled rule that matches wins; otherwise the standard
 * instant reply is used. All times are Philippine time (UTC+8, no daylight saving).
 *  away   : from/to are local date-times "YYYY-MM-DDTHH:mm" (holiday, travel, a busy week). Placeholder {{backOn}}.
 *  hours  : used OUTSIDE the working days and hours given by days/open/close. Placeholder {{nextOpen}}.
 *  topic  : used when the form's topic (or "quote") contains one of the comma-separated words in match.
 */
export interface Rule {
  id: string; label: string; enabled: boolean; kind: RuleKind; applies: "both" | "contact" | "quote";
  from: string; to: string; days: number[]; open: string; close: string; match: string; subject: string; body: string;
}
export interface FollowSettings {
  enabled: boolean;
  fromName: string;
  fromAddress: string;
  replyTo: string;
  autoReply: Template;
  rules: Rule[];
  bookingConfirm: Template;
  sequence: { enabled: boolean; steps: Step[] };
}

const DOMAIN = "tophcomm.systems";
const SITE = "https://tophcomm.systems";
const KEY_SETTINGS = "sq:cfg";
const PRE_USER = "sq:u:";
const PRE_SUPP = "sq:x:";
const PRE_AR = "sq:ar:";
const PRE_DAY = "sq:day:";
const DAY_MS = 86_400_000;
const MAX_STEPS = 6;
const MAX_RULES = 10;
const MANILA_MS = 8 * 3_600_000;
const SIGNATURE = "Fritz F. Suarez, CLSSMBB®, CPM®, CLMP®, CLSCM®, CISSP®, PMP®\nTophcomm Systems | FS Softwares";

export const DEFAULTS: FollowSettings = {
  enabled: false, // the owner reads the wording, presses Test, then switches it on
  fromName: "Tophcomm Systems",
  fromAddress: `hello@${DOMAIN}`,
  replyTo: `hello@${DOMAIN}`,
  autoReply: {
    enabled: true,
    subject: "We received your message, {{firstName}}",
    body:
      "Hi {{firstName}},\n\nThank you for contacting Tophcomm Systems. Your message about \"{{topic}}\" has reached us, and a person will reply within one business day.\n\n" +
      "If it is time-sensitive, reply to this email with the details or choose a call time at {{site}}/contact/.\n\n" +
      SIGNATURE,
  },
  rules: [],
  bookingConfirm: {
    enabled: true,
    subject: "Your call with Tophcomm Systems: {{when}}",
    body:
      "Hi {{firstName}},\n\nYour call is booked.\n\nWhen: {{when}}\nLength: {{minutes}} minutes\n\n" +
      "We will send the meeting link by reply to this email before the call. A calendar file is attached so it lands in your calendar. " +
      "If the time no longer works, just reply and we will move it.\n\n" +
      SIGNATURE,
  },
  sequence: {
    enabled: true,
    steps: [
      {
        day: 2,
        subject: "A readiness check before your next rollout",
        body:
          "Hi {{firstName}},\n\nWhatever you are planning, a network rollout, a systems change or a security review, delays usually come from the same few gaps found too late. " +
          "We wrote a short checklist to find them early:\n\n{{site}}/insights/telecom-rollout-readiness-checklist/\n\nIf one item worries you, reply and tell us which. We read every reply.\n\n" +
          SIGNATURE,
      },
      {
        day: 5,
        subject: "Choosing an ERP for a construction business",
        body:
          "Hi {{firstName}},\n\nMost ERP projects in construction go wrong at project costing and procurement, not at the finance basics. " +
          "This article lays out what to ask a vendor before you sign:\n\n{{site}}/insights/choosing-an-erp-for-construction/\n\nYou can also see what FS ERP covers at {{site}}/products/.\n\n" +
          SIGNATURE,
      },
      {
        day: 9,
        subject: "Why we build static-first, and why it is safer",
        body:
          "Hi {{firstName}},\n\nFewer moving parts means fewer ways in. Here is how that thinking shapes the way we build websites and the systems behind them:\n\n" +
          "{{site}}/insights/why-static-first-is-a-security-advantage/\n\n" +
          SIGNATURE,
      },
      {
        day: 14,
        subject: "Would a second pair of eyes help?",
        body:
          "Hi {{firstName}},\n\nIf there is a project on your desk, we are glad to look at it with you and tell you honestly where we can help and where we cannot. " +
          "Pick a time that suits you at {{site}}/contact/ or simply reply to this email.\n\nThis is our last note in this series.\n\n" +
          SIGNATURE,
      },
    ],
  },
};

// ---------- small helpers ----------
const reply = (body: unknown, status: number, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra } });
const oneLine = (s: string, max: number) => cleanText(String(s ?? ""), max).replace(/[\r\n]+/g, " ").trim();
const bodyText = (s: unknown, max: number): string =>
  String(s ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202e]/g, "").trim().slice(0, max);
const EMAIL_RE = /^[^\s@<>"'()\[\],;:\\]{1,64}@[a-z0-9.-]{1,200}\.[a-z]{2,24}$/i;
const toHex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const b64url = (s: string) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s: string) => { try { return atob(s.replace(/-/g, "+").replace(/_/g, "/")); } catch { return ""; } };
const maskEmail = (e: string) => { const [l, d] = e.split("@"); return `${(l ?? "").slice(0, 1)}***@${d ?? ""}`; };
const int = (v: unknown, min: number, max: number, dflt: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : dflt; };
const bool = (v: unknown, dflt: boolean) => (typeof v === "boolean" ? v : dflt);

async function hmacHex(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg)));
}
const sameText = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

export async function emailHash(env: FollowEnv, email: string): Promise<string> {
  return (await sha256Hex(`${env.IP_HASH_SALT ?? ""}|e|${email.trim().toLowerCase()}`)).slice(0, 32);
}
const domainOf = (env: FollowEnv) => ((env.MAIL_FROM || "").split("@")[1] || DOMAIN).toLowerCase();
const apiBase = (env: FollowEnv) => `https://forms.${domainOf(env)}`;

/** True when visitor mail can be sent at all: a Resend key, a sender and the secret used to sign unsubscribe links. */
export const followReady = (env: FollowEnv): boolean => Boolean(env.RESEND_API_KEY && env.MAIL_FROM && env.IP_HASH_SALT);

export function defer(ctx: { waitUntil(p: Promise<unknown>): void } | undefined, p: Promise<unknown>): Promise<void> | void {
  const safe = p.then(() => undefined, () => undefined);
  if (ctx) { ctx.waitUntil(safe); return; }
  return safe;
}

// ---------- settings ----------
function sanitizeTemplate(raw: unknown, d: Template): Template {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const subject = oneLine(String(r.subject ?? d.subject), 150);
  const body = bodyText(r.body ?? d.body, 4000);
  return { enabled: bool(r.enabled, d.enabled), subject: subject || d.subject, body: body || d.body };
}

// ---------- reply rules (Philippine time) ----------
const LOCAL_DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const minsOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export function localToMs(v: string): number | null {
  if (!LOCAL_DT.test(v)) return null;
  const [d, t] = v.split("T");
  const [y, mo, da] = d.split("-").map(Number);
  const [h, mi] = t.split(":").map(Number);
  const ms = Date.UTC(y, mo - 1, da, h, mi) - MANILA_MS;
  return Number.isFinite(ms) ? ms : null;
}
export function manilaStamp(ms: number): string {
  const d = new Date(ms + MANILA_MS);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} Philippine time`;
}
function sanitizeRule(raw: unknown, i: number): Rule | null {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const kind: RuleKind = o.kind === "hours" || o.kind === "topic" ? o.kind : "away";
  const subject = oneLine(String(o.subject ?? ""), 150);
  const body = bodyText(o.body, 4000);
  if (!subject || !body) return null; // empty rows never use up one of the slots
  const days = Array.isArray(o.days) ? [...new Set((o.days as unknown[]).slice(0, 14).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort() : [1, 2, 3, 4, 5];
  let open = String(o.open ?? ""), close = String(o.close ?? "");
  if (!HHMM.test(open) || !HHMM.test(close) || minsOf(open) >= minsOf(close)) { open = "09:00"; close = "17:00"; }
  const from = LOCAL_DT.test(String(o.from ?? "")) ? String(o.from) : "";
  const to = LOCAL_DT.test(String(o.to ?? "")) ? String(o.to) : "";
  const id = String(o.id ?? "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 24) || `r${i + 1}`;
  const names: Record<RuleKind, string> = { away: "Away notice", hours: "After-hours reply", topic: "Topic reply" };
  return {
    id, label: oneLine(String(o.label ?? ""), 60) || names[kind], enabled: bool(o.enabled, true), kind,
    applies: o.applies === "contact" || o.applies === "quote" ? o.applies : "both",
    from, to, days, open, close, match: oneLine(String(o.match ?? ""), 200), subject, body,
  };
}
export function ruleMatches(r: Rule, kind: "contact" | "quote", topic: string, ms: number): boolean {
  if (!r.enabled) return false;
  if (r.applies !== "both" && r.applies !== kind) return false;
  if (r.kind === "away") {
    const a = localToMs(r.from), b = localToMs(r.to);
    return a !== null && b !== null && a <= ms && ms < b;
  }
  if (r.kind === "hours") {
    const d = new Date(ms + MANILA_MS);
    const t = d.getUTCHours() * 60 + d.getUTCMinutes();
    const inside = r.days.includes(d.getUTCDay()) && t >= minsOf(r.open) && t < minsOf(r.close);
    return !inside;
  }
  const words = r.match.toLowerCase().split(",").map((w) => w.trim()).filter(Boolean);
  const hay = `${kind === "quote" ? "quote " : ""}${topic}`.toLowerCase();
  return words.length > 0 && words.some((w) => hay.includes(w));
}
export function nextOpenMs(r: Rule, ms: number): number | null {
  const base = ms + MANILA_MS;
  const midnight = Math.floor(base / DAY_MS) * DAY_MS;
  for (let k = 0; k < 8; k++) {
    const cand = midnight + k * DAY_MS + minsOf(r.open) * 60_000;
    if (r.days.includes(new Date(cand).getUTCDay()) && cand - MANILA_MS > ms) return cand - MANILA_MS;
  }
  return null;
}
function ruleVars(r: Rule, ms: number): Pick<Vars, "backOn" | "nextOpen"> {
  const to = r.kind === "away" ? localToMs(r.to) : null;
  const next = r.kind === "hours" ? nextOpenMs(r, ms) : null;
  return { backOn: to ? manilaStamp(to) : "", nextOpen: next ? manilaStamp(next) : "" };
}
/** The wording an enquiry gets right now: the first enabled rule that matches, else the standard instant reply. */
export function pickReply(s: FollowSettings, kind: "contact" | "quote", topic: string, ms: number): { tpl: Template; rule: Rule | null; extra: Pick<Vars, "backOn" | "nextOpen"> } {
  const rule = s.rules.find((r) => ruleMatches(r, kind, topic, ms)) ?? null;
  if (!rule) return { tpl: s.autoReply, rule: null, extra: {} };
  return { tpl: { enabled: true, subject: rule.subject, body: rule.body }, rule, extra: ruleVars(rule, ms) };
}

export function sanitizeSettings(raw: unknown, domain = DOMAIN): FollowSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const esc = domain.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const fromOk = new RegExp(`^[a-z0-9._-]{1,40}@${esc}$`, "i");
  const from = String(r.fromAddress ?? "").trim().toLowerCase();
  const rt = String(r.replyTo ?? "").trim().toLowerCase();
  const fromName = oneLine(String(r.fromName ?? DEFAULTS.fromName), 60).replace(/[<>"]/g, "") || DEFAULTS.fromName;
  const seq = (r.sequence && typeof r.sequence === "object" ? r.sequence : {}) as Record<string, unknown>;
  let steps = DEFAULTS.sequence.steps;
  if (Array.isArray(seq.steps)) {
    steps = (seq.steps as unknown[])
      .slice(0, 40) // bound the work before cleaning
      .map((s) => {
        const o = (s && typeof s === "object" ? s : {}) as Record<string, unknown>;
        return { day: int(o.day, 1, 60, 3), subject: oneLine(String(o.subject ?? ""), 150), body: bodyText(o.body, 4000) };
      })
      .filter((s) => s.subject && s.body) // empty rows never use up one of the slots
      .sort((a, b) => a.day - b.day)
      .slice(0, MAX_STEPS);
  }
  return {
    enabled: bool(r.enabled, DEFAULTS.enabled),
    fromName,
    fromAddress: fromOk.test(from) ? from : `hello@${domain}`,
    replyTo: EMAIL_RE.test(rt) ? rt : `hello@${domain}`,
    autoReply: sanitizeTemplate(r.autoReply, DEFAULTS.autoReply),
    rules: Array.isArray(r.rules) ? (r.rules as unknown[]).slice(0, 40).map(sanitizeRule).filter((x): x is Rule => !!x).slice(0, MAX_RULES) : [],
    bookingConfirm: sanitizeTemplate(r.bookingConfirm, DEFAULTS.bookingConfirm),
    sequence: { enabled: bool(seq.enabled, DEFAULTS.sequence.enabled), steps },
  };
}

export async function getSettings(env: FollowEnv): Promise<FollowSettings> {
  return sanitizeSettings(await readJson<unknown>(KEY_SETTINGS, env), domainOf(env));
}

// ---------- rendering ----------
export interface Vars { firstName: string; topic?: string; when?: string; minutes?: string; backOn?: string; nextOpen?: string }
export function firstNameOf(name: string): string {
  const w = String(name ?? "").trim().split(/\s+/)[0] ?? "";
  return w.replace(/[^\p{L}\p{M}'.-]/gu, "").slice(0, 30) || "there";
}
export function render(tpl: string, vars: Vars): string {
  const map: Record<string, string> = { firstName: vars.firstName, topic: vars.topic ?? "your enquiry", when: vars.when ?? "", minutes: vars.minutes ?? "", backOn: vars.backOn ?? "", nextOpen: vars.nextOpen ?? "", site: SITE };
  return tpl.replace(/\{\{\s*([a-zA-Z]+)\s*\}\}/g, (_m, k: string) => map[k] ?? "");
}

// ---------- sending (Resend) ----------
interface Out { to: string; subject: string; text: string; replyTo: string; headers?: Record<string, string>; attachments?: { filename: string; content: string }[] }

async function sendVisitor(env: FollowEnv, s: FollowSettings, out: Out): Promise<string | null> {
  if (!followReady(env)) return "resend_not_set";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: `${s.fromName} <${s.fromAddress}>`,
        to: [out.to],
        subject: out.subject,
        text: out.text,
        reply_to: out.replyTo,
        headers: out.headers,
        attachments: out.attachments,
      }),
    });
    return res.ok ? null : `v_${res.status}`;
  } catch {
    return "v_unreachable";
  }
}

// ---------- daily budget and log ----------
interface DayRec { n: number; log: { at: string; kind: string; to: string; code: string }[] }
const dayKey = () => PRE_DAY + new Date().toISOString().slice(0, 10).replace(/-/g, "");
const dailyCap = (env: FollowEnv) => int(env.SEQ_DAILY_CAP, 1, 5000, 60);
const loadDay = async (env: FollowEnv): Promise<DayRec> => (await readJson<DayRec>(dayKey(), env)) ?? { n: 0, log: [] };
const saveDay = (env: FollowEnv, d: DayRec) => env.FORMS_KV.put(dayKey(), JSON.stringify({ n: d.n, log: d.log.slice(-30) }), { expirationTtl: 3 * 86_400 });
const note = (d: DayRec, kind: string, to: string, code: string | null) => { d.n++; d.log.push({ at: new Date().toISOString(), kind, to: maskEmail(to), code: code ?? "ok" }); };

// ---------- calendar file ----------
const icsStamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/[;,]/g, (c) => "\\" + c).replace(/\r?\n/g, "\\n");
export function buildIcs(ref: string, title: string, startMs: number, endMs: number, note: string): string {
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Tophcomm Systems//Booking//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT", `UID:${ref}@${DOMAIN}`, `DTSTAMP:${icsStamp(Date.now())}`, `DTSTART:${icsStamp(startMs)}`, `DTEND:${icsStamp(endMs)}`,
    `SUMMARY:${icsText(title)}`, `DESCRIPTION:${icsText(note)}`, "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n") + "\r\n";
}
const toB64 = (s: string) => { const b = new TextEncoder().encode(s); let bin = ""; for (const c of b) bin += String.fromCharCode(c); return btoa(bin); };

// ---------- unsubscribe links ----------
async function unsubUrl(env: FollowEnv, email: string): Promise<string> {
  const e = b64url(email.trim().toLowerCase());
  const t = (await hmacHex(env.IP_HASH_SALT ?? "", `unsub:${email.trim().toLowerCase()}`)).slice(0, 32);
  return `${apiBase(env)}/api/unsub?e=${e}&t=${t}`;
}

// ---------- enrolment ----------
interface Sub { e: string; n: string; at: number; step: number; due: number; fails: number }

async function enroll(env: FollowEnv, s: FollowSettings, email: string, firstName: string): Promise<void> {
  if (!s.sequence.enabled || s.sequence.steps.length === 0) return;
  const h = await emailHash(env, email);
  await env.FORMS_KV.delete(PRE_SUPP + h); // a fresh, explicit request replaces an old unsubscribe
  if (await env.FORMS_KV.get(PRE_USER + h)) return; // already in the sequence
  const now = Date.now();
  const due = now + s.sequence.steps[0].day * DAY_MS;
  const rec: Sub = { e: email.trim().toLowerCase(), n: firstName, at: now, step: 0, due, fails: 0 };
  await env.FORMS_KV.put(PRE_USER + h, JSON.stringify(rec), { metadata: { due }, expirationTtl: 120 * 86_400 });
}

// ---------- entry points used by the form and booking handlers ----------
export async function afterSubmit(env: FollowEnv, a: { kind: "contact" | "quote"; name: string; email: string; topic?: string; followUps: boolean }): Promise<void> {
  if (!followReady(env) || !EMAIL_RE.test(a.email)) return;
  const s = await getSettings(env);
  if (!s.enabled) return;
  const first = firstNameOf(a.name);
  if (a.followUps) await enroll(env, s, a.email, first);
  if (!s.autoReply.enabled) return;
  const h = await emailHash(env, a.email);
  if (await env.FORMS_KV.get(PRE_AR + h)) return; // one auto-reply per address per day
  const day = await loadDay(env);
  if (day.n >= dailyCap(env)) return;
  await env.FORMS_KV.put(PRE_AR + h, "1", { expirationTtl: 86_400 });
  const pick = pickReply(s, a.kind, a.topic ?? "", Date.now());
  const vars: Vars = { firstName: first, topic: a.kind === "quote" ? "your quote request" : a.topic || "your enquiry", ...pick.extra };
  const code = await sendVisitor(env, s, { to: a.email, subject: render(pick.tpl.subject, vars), text: render(pick.tpl.body, vars), replyTo: s.replyTo });
  note(day, pick.rule ? `auto-reply: ${pick.rule.label}`.slice(0, 50) : "auto-reply", a.email, code);
  await saveDay(env, day);
}

export async function afterBooking(env: FollowEnv, a: { ref: string; name: string; email: string; title: string; startMs: number; endMs: number; minutes: number; when: string; followUps: boolean }): Promise<void> {
  if (!followReady(env) || !EMAIL_RE.test(a.email)) return;
  const s = await getSettings(env);
  if (!s.enabled) return;
  const first = firstNameOf(a.name);
  if (a.followUps) await enroll(env, s, a.email, first);
  if (!s.bookingConfirm.enabled) return;
  const day = await loadDay(env);
  if (day.n >= dailyCap(env)) return;
  const vars: Vars = { firstName: first, when: a.when, minutes: String(a.minutes) };
  const ics = buildIcs(a.ref, a.title, a.startMs, a.endMs, "Tophcomm Systems. We will send the meeting link by email before the call.");
  const code = await sendVisitor(env, s, {
    to: a.email, subject: render(s.bookingConfirm.subject, vars), text: render(s.bookingConfirm.body, vars), replyTo: s.replyTo,
    attachments: [{ filename: "tophcomm-call.ics", content: toB64(ics) }],
  });
  note(day, "booking", a.email, code);
  await saveDay(env, day);
}

// ---------- the daily job ----------
export async function runSequences(env: FollowEnv): Promise<{ sent: number; failed: number }> {
  if (!followReady(env)) return { sent: 0, failed: 0 };
  const s = await getSettings(env);
  if (!s.enabled || !s.sequence.enabled) return { sent: 0, failed: 0 };
  const steps = s.sequence.steps;
  const perRun = int(env.SEQ_RUN_CAP, 1, 40, 12); // keeps one run well inside the free plan's 50 subrequests
  const day = await loadDay(env);
  const room = Math.max(0, Math.min(perRun, dailyCap(env) - day.n));
  const now = Date.now();
  let sent = 0, failed = 0;

  const list = await env.FORMS_KV.list<{ due?: number }>({ prefix: PRE_USER, limit: 200 });
  for (const k of list.keys) {
    if (sent + failed >= room) break;
    if ((k.metadata?.due ?? 0) > now) continue;
    const rec = await readJson<Sub>(k.name, env);
    if (!rec) continue;
    const step = steps[rec.step];
    if (!step) { await env.FORMS_KV.delete(k.name); continue; } // finished, or the steps were shortened
    const vars: Vars = { firstName: rec.n || "there" };
    const link = await unsubUrl(env, rec.e);
    const text = `${render(step.body, vars)}\n\n--\nYou are getting this because you asked for follow-up emails at tophcomm.systems.\nUnsubscribe: ${link}\nTophcomm Systems Inc.`;
    const code = await sendVisitor(env, s, {
      to: rec.e, subject: render(step.subject, vars), text, replyTo: s.replyTo,
      headers: { "List-Unsubscribe": `<${link}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    });
    note(day, `step ${rec.step + 1}`, rec.e, code);
    if (code) {
      failed++;
      rec.fails++;
      if (rec.fails >= 3) { await env.FORMS_KV.delete(k.name); continue; }
      await env.FORMS_KV.put(k.name, JSON.stringify(rec), { metadata: { due: now + DAY_MS }, expirationTtl: 120 * 86_400 });
      rec.due = now + DAY_MS;
      continue;
    }
    sent++;
    rec.step++;
    rec.fails = 0;
    const next = steps[rec.step];
    if (!next) { await env.FORMS_KV.delete(k.name); continue; } // sequence complete: nothing is kept
    rec.due = rec.at + next.day * DAY_MS;
    await env.FORMS_KV.put(k.name, JSON.stringify(rec), { metadata: { due: Math.max(rec.due, now + 3_600_000) }, expirationTtl: 120 * 86_400 });
  }
  if (sent + failed > 0) await saveDay(env, day);
  return { sent, failed };
}

// ---------- public: unsubscribe ----------
const PAGE_HEADERS = {
  "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};
const page = (title: string, bodyHtml: string, status = 200) =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title>` +
      `<style>body{font:16px/1.55 system-ui,sans-serif;background:#0b1220;color:#e8edf7;margin:0;display:grid;place-items:center;min-height:100vh;padding:16px}` +
      `main{max-width:30rem;background:#111b2f;border:1px solid #243452;border-radius:14px;padding:28px}h1{font-size:1.25rem;margin:0 0 .6rem}` +
      `p{margin:.4rem 0 1rem;color:#c3cde0}button{background:#d4a94a;color:#101826;border:0;border-radius:10px;padding:.7rem 1.2rem;font:inherit;font-weight:600;cursor:pointer}` +
      `a{color:#d4a94a}</style></head><body><main>${bodyHtml}</main></body></html>`,
    { status, headers: PAGE_HEADERS },
  );

async function verifyUnsub(env: FollowEnv, url: URL): Promise<string | null> {
  const email = unb64url(url.searchParams.get("e") ?? "").toLowerCase();
  const t = url.searchParams.get("t") ?? "";
  if (!env.IP_HASH_SALT || !EMAIL_RE.test(email) || !/^[a-f0-9]{32}$/.test(t)) return null;
  const want = (await hmacHex(env.IP_HASH_SALT, `unsub:${email}`)).slice(0, 32);
  return sameText(want, t) ? email : null;
}

export async function handleFollowPublic(request: Request, url: URL, env: FollowEnv): Promise<Response | null> {
  if (url.pathname !== "/api/unsub") return null;
  if (request.method !== "GET" && request.method !== "POST") return page("Not allowed", "<h1>Not allowed</h1>", 405);
  const ip = request.headers.get("CF-Connecting-IP") ?? "0.0.0.0";
  if (await rateLimited(ip, env, "unsub", 30)) return page("Too many requests", "<h1>Too many requests</h1><p>Please try again later.</p>", 429);
  const email = await verifyUnsub(env, url);
  if (!email) return page("Link not valid", "<h1>This link is not valid</h1><p>Open the unsubscribe link from the email again, or reply to that email and we will remove you by hand.</p>", 400);

  if (request.method === "GET") {
    return page(
      "Unsubscribe",
      `<h1>Stop follow-up emails?</h1><p>This will stop the follow-up emails sent to ${maskEmail(email)}. Replies to your own messages are not affected.</p>` +
        `<form method="post" action=""><button type="submit">Unsubscribe</button></form>`,
    );
  }
  const h = await emailHash(env, email);
  await env.FORMS_KV.delete(PRE_USER + h);
  await env.FORMS_KV.put(PRE_SUPP + h, "1");
  return page("Unsubscribed", `<h1>You are unsubscribed</h1><p>No more follow-up emails will be sent to ${maskEmail(email)}.</p><p><a href="${SITE}/">Back to the website</a></p>`);
}

// ---------- admin ----------
async function jsonBody(request: Request): Promise<Record<string, unknown> | null> {
  const raw = await request.text();
  if (raw.length > 60_000) return null;
  try { const v = JSON.parse(raw); return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null; } catch { return null; }
}

function nowInfo(s: FollowSettings) {
  const ms = Date.now();
  return { manila: manilaStamp(ms), rule: pickReply(s, "contact", "", ms).rule?.label ?? null };
}

export async function handleFollowAdmin(request: Request, url: URL, env: FollowEnv, me: string, cors: Record<string, string>): Promise<Response | null> {
  if (!url.pathname.startsWith("/api/admin/followups")) return null;

  if (request.method === "GET" && url.pathname === "/api/admin/followups") {
    const list = await env.FORMS_KV.list({ prefix: PRE_USER, limit: 200 });
    const people = (await Promise.all(list.keys.map(async (k) => {
      const v = await readJson<Sub>(k.name, env);
      return v ? { id: k.name.slice(PRE_USER.length), email: v.e, name: v.n, step: v.step, due: new Date(v.due).toISOString(), fails: v.fails } : null;
    }))).filter((x): x is NonNullable<typeof x> => !!x);
    const day = await loadDay(env);
    return reply({ ok: true, settings: await getSettings(env), ready: followReady(env), defaults: DEFAULTS, today: { sent: day.n, cap: dailyCap(env), log: day.log.slice(-15).reverse() }, now: nowInfo(await getSettings(env)), waiting: people.length, people }, 200, cors);
  }

  if (request.method === "PUT" && url.pathname === "/api/admin/followups/settings") {
    const b = await jsonBody(request);
    if (!b) return reply({ ok: false, error: "bad_json" }, 400, cors);
    const s = sanitizeSettings(b, domainOf(env));
    await env.FORMS_KV.put(KEY_SETTINGS, JSON.stringify(s));
    await audit(env, me, "followups_settings", s.enabled ? "on" : "off");
    return reply({ ok: true, settings: s }, 200, cors);
  }

  if (request.method === "POST" && url.pathname === "/api/admin/followups/test") {
    if (!followReady(env)) return reply({ ok: false, error: "resend_not_set" }, 200, cors);
    const b = (await jsonBody(request)) ?? {};
    const s = await getSettings(env);
    const which = String(b.which ?? "autoReply");
    const vars: Vars = { firstName: firstNameOf(me.split("@")[0]), topic: "your test enquiry", when: "Mon 2027-01-04 10:00 Philippine time (UTC+8)", minutes: "30" };
    let subject = "", text = "";
    const extra: Pick<Out, "headers" | "attachments"> = {};
    if (which === "bookingConfirm") {
      subject = render(s.bookingConfirm.subject, vars); text = render(s.bookingConfirm.body, vars);
      const t0 = Date.now() + 7 * DAY_MS;
      extra.attachments = [{ filename: "tophcomm-call.ics", content: toB64(buildIcs("test", "Test call", t0, t0 + 1_800_000, "Test")) }];
    } else if (which === "step") {
      const st = s.sequence.steps[int(b.index, 0, MAX_STEPS - 1, 0)];
      if (!st) return reply({ ok: false, error: "no_such_step" }, 200, cors);
      const link = await unsubUrl(env, me);
      subject = render(st.subject, vars);
      text = `${render(st.body, vars)}\n\n--\nYou are getting this because you asked for follow-up emails at tophcomm.systems.\nUnsubscribe: ${link}\nTophcomm Systems Inc.`;
      extra.headers = { "List-Unsubscribe": `<${link}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
    } else if (which === "rule") {
      const rl = s.rules[int(b.index, 0, MAX_RULES - 1, 0)];
      if (!rl) return reply({ ok: false, error: "no_such_rule" }, 200, cors);
      const now = Date.now();
      const rv = ruleVars(rl, now);
      subject = render(rl.subject, { ...vars, backOn: rv.backOn || manilaStamp(now + 2 * DAY_MS), nextOpen: rv.nextOpen || manilaStamp(now + DAY_MS) });
      text = render(rl.body, { ...vars, backOn: rv.backOn || manilaStamp(now + 2 * DAY_MS), nextOpen: rv.nextOpen || manilaStamp(now + DAY_MS) });
    } else {
      subject = render(s.autoReply.subject, vars); text = render(s.autoReply.body, vars);
    }
    const code = await sendVisitor(env, s, { to: me, subject: `[Test] ${subject}`, text, replyTo: s.replyTo, ...extra });
    await audit(env, me, "followups_test", which);
    return reply({ ok: !code, code: code ?? undefined, to: me }, 200, cors);
  }

  if (request.method === "POST" && url.pathname === "/api/admin/followups/remove") {
    const b = await jsonBody(request);
    const id = typeof b?.id === "string" ? b.id : "";
    if (!/^[a-f0-9]{32}$/.test(id)) return reply({ ok: false, error: "bad_id" }, 400, cors);
    await env.FORMS_KV.delete(PRE_USER + id);
    await audit(env, me, "followups_remove", id.slice(0, 8));
    return reply({ ok: true }, 200, cors);
  }

  return reply({ ok: false, error: "not_found" }, 404, cors);
}
