/**
 * Built-in booking calendar. No third-party account and no key: visitors pick a free slot on the website, the team gets an
 * email with the visitor as Reply-To, and every setting and booking is managed in Console > Bookings.
 *
 *  GET  /api/booking/slots                 public: open slots for the next weeks (UTC instants, the page shows them in the visitor's time zone)
 *  POST /api/booking/book                  public: Turnstile, honeypot, time-trap, rate limit; claims one slot
 *  --- admin (Cloudflare Access, same checks as the rest of the console) ---
 *  GET  /api/admin/booking                 settings and upcoming bookings
 *  PUT  /api/admin/booking/settings        days, hours, call length, buffer, notice, horizon, daily limit, on/off
 *  POST /api/admin/booking/cancel          { key }  frees the slot
 *
 * A booking is one KV key whose NAME carries the start time and length (bk:YYYYMMDDTHHMM:<minutes>), so open slots can be worked out
 * from a single list call. Only the name, email, topic and note the visitor typed are stored, and only until 30 days after the call.
 * The host calendar runs on a fixed Philippine-time offset (UTC+8, no daylight saving), which keeps the slot maths exact.
 */
import { z } from "zod";
import { cleanText } from "../../../shared/site-config";
import { audit, randomHex, rateLimited, readJson, verifyTurnstile, type GuardEnv } from "./guards";
import { sendMail, type MailEnv } from "./mail";
import { afterBooking, defer, type FollowEnv } from "./followups";

export interface BookingEnv extends GuardEnv, MailEnv, Pick<FollowEnv, "SEQ_DAILY_CAP" | "SEQ_RUN_CAP"> {
  ALLOWED_ORIGINS: string;
  MIN_FILL_MS?: string;
}

export interface BookingSettings {
  enabled: boolean;
  title: string;
  days: number[]; // 0 = Sunday ... 6 = Saturday, in host time
  startHour: number;
  endHour: number;
  durationMin: number;
  bufferMin: number;
  noticeHours: number;
  horizonDays: number;
  maxPerDay: number;
}

export const OFFSET_MIN = 480; // Philippine time, UTC+8, no daylight saving
export const TZ_LABEL = "Philippine time (UTC+8)";
export const DEFAULT_SETTINGS: BookingSettings = {
  enabled: true, title: "Discovery call", days: [1, 2, 3, 4, 5], startHour: 9, endHour: 17, durationMin: 30, bufferMin: 15, noticeHours: 12, horizonDays: 21, maxPerDay: 6,
};

const SETTINGS_KEY = "bk:cfg";
const PREFIX = "bk:";
const KEY_RE = /^bk:(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2}):(\d{2,3})$/;
const MAX_BODY = 8 * 1024;
const MAX_SLOTS = 400;
const clamp = (v: unknown, lo: number, hi: number, dflt: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt; };

export function sanitizeSettings(raw: unknown): BookingSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_SETTINGS;
  const days = Array.isArray(r.days) ? [...new Set((r.days as unknown[]).map((x) => Math.round(Number(x))).filter((x) => x >= 0 && x <= 6))].sort() : d.days;
  const startHour = clamp(r.startHour, 0, 22, d.startHour);
  const endHour = Math.max(startHour + 1, clamp(r.endHour, 1, 24, d.endHour));
  return {
    enabled: r.enabled !== false,
    title: cleanText(String(r.title ?? d.title).replace(/[<>]/g, ""), 60) || d.title,
    days: days.length ? days : d.days,
    startHour, endHour,
    durationMin: clamp(r.durationMin, 15, 120, d.durationMin),
    bufferMin: clamp(r.bufferMin, 0, 60, d.bufferMin),
    noticeHours: clamp(r.noticeHours, 0, 168, d.noticeHours),
    horizonDays: clamp(r.horizonDays, 1, 60, d.horizonDays),
    maxPerDay: clamp(r.maxPerDay, 1, 24, d.maxPerDay),
  };
}

export async function getSettings(env: { FORMS_KV: KVNamespace }): Promise<BookingSettings> {
  const raw = await readJson<unknown>(SETTINGS_KEY, env);
  return raw ? sanitizeSettings(raw) : { ...DEFAULT_SETTINGS };
}
export async function bookingEnabled(env: { FORMS_KV: KVNamespace }): Promise<boolean> {
  try { return (await getSettings(env)).enabled; } catch { return false; }
}

// ----- slot maths -----
interface Booked { start: number; dur: number }
const pad = (n: number) => String(n).padStart(2, "0");
export function keyFor(startMs: number, dur: number): string {
  const d = new Date(startMs);
  return `${PREFIX}${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}:${dur}`;
}
export function parseKey(key: string): Booked | null {
  const m = KEY_RE.exec(key);
  if (!m) return null;
  return { start: Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]), dur: +m[6] };
}

export function generateSlots(s: BookingSettings, now: number, booked: Booked[]): number[] {
  const off = OFFSET_MIN * 60_000;
  const day0 = Math.floor((now + off) / 86_400_000);
  const perDay = new Map<number, number>();
  for (const b of booked) { const k = Math.floor((b.start + off) / 86_400_000); perDay.set(k, (perDay.get(k) ?? 0) + 1); }
  const step = s.durationMin + s.bufferMin;
  const out: number[] = [];
  for (let i = 0; i <= s.horizonDays && out.length < MAX_SLOTS; i++) {
    const day = day0 + i;
    if (!s.days.includes(new Date(day * 86_400_000).getUTCDay())) continue;
    if ((perDay.get(day) ?? 0) >= s.maxPerDay) continue;
    for (let t = s.startHour * 60; t + s.durationMin <= s.endHour * 60; t += step) {
      const start = day * 86_400_000 + t * 60_000 - off;
      if (start < now + s.noticeHours * 3_600_000) continue;
      const end = start + s.durationMin * 60_000;
      const clash = booked.some((b) => b.start - s.bufferMin * 60_000 < end && b.start + b.dur * 60_000 + s.bufferMin * 60_000 > start);
      if (!clash) out.push(start);
    }
  }
  return out;
}

async function bookedList(env: { FORMS_KV: KVNamespace }, now: number): Promise<Booked[]> {
  const list = await env.FORMS_KV.list({ prefix: PREFIX + "2", limit: 1000 }); // keys start with the year, which excludes bk:cfg
  const out: Booked[] = [];
  for (const k of list.keys) { const b = parseKey(k.name); if (b && b.start + b.dur * 60_000 > now - 86_400_000) out.push(b); }
  return out;
}

// ----- helpers -----
const reply = (body: unknown, status: number, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Content-Type": "application/json; charset=utf-8", ...extra } });
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export function hostLabel(startMs: number): string {
  const d = new Date(startMs + OFFSET_MIN * 60_000);
  return `${DOW[d.getUTCDay()]} ${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} ${TZ_LABEL}`;
}
const noControl = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");

const bookSchema = z.object({
  slot: z.string().max(40),
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().max(120).regex(/^[^\s@<>"']{1,64}@[a-z0-9.-]{1,200}\.[a-z]{2,24}$/i),
  topic: z.string().trim().max(60).optional().default(""),
  notes: z.string().trim().max(1000).optional().default(""),
  // The site always sends true. Optional so a browser still running an older cached copy keeps working; an explicit false is refused.
  consent: z.literal(true).optional(),
  followUps: z.boolean().optional().default(false),
  turnstileToken: z.string().max(4096).optional().default(""),
  startedAt: z.number().int(),
  website: z.string().max(300).optional().default(""),
});

export async function handleBookingPublic(request: Request, url: URL, env: BookingEnv, ctx?: { waitUntil(p: Promise<unknown>): void }): Promise<Response | null> {
  if (!url.pathname.startsWith("/api/booking/")) return null;
  const origin = request.headers.get("Origin");
  const originOk = !!origin && env.ALLOWED_ORIGINS.split(",").map((o) => o.trim()).includes(origin);
  const echo: Record<string, string> = originOk ? { "Access-Control-Allow-Origin": origin!, Vary: "Origin", "Cache-Control": "no-store" } : { Vary: "Origin", "Cache-Control": "no-store" };

  if (request.method === "OPTIONS") {
    return new Response(null, { status: originOk ? 204 : 403, headers: { ...echo, "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "600" } });
  }

  if (request.method === "GET" && url.pathname === "/api/booking/slots") {
    const s = await getSettings(env);
    if (!s.enabled) return reply({ ok: true, enabled: false }, 200, echo);
    const now = Date.now();
    const slots = generateSlots(s, now, await bookedList(env, now)).map((ms) => new Date(ms).toISOString());
    return reply({ ok: true, enabled: true, title: s.title, durationMin: s.durationMin, tzLabel: TZ_LABEL, slots }, 200, echo);
  }

  if (request.method === "POST" && url.pathname === "/api/booking/book") {
    if (!originOk) return reply({ ok: false, error: "origin" }, 403, echo);
    if (!(request.headers.get("Content-Type") ?? "").toLowerCase().startsWith("application/json")) return reply({ ok: false, error: "type" }, 415, echo);
    const raw = await request.text();
    if (raw.length > MAX_BODY) return reply({ ok: false, error: "too_large" }, 413, echo);
    let body: z.infer<typeof bookSchema>;
    try { body = bookSchema.parse(JSON.parse(raw)); } catch { return reply({ ok: false, error: "invalid" }, 422, echo); }
    if (body.website) return reply({ ok: true, ref: "0".repeat(12) }, 200, echo); // honeypot: pretend success
    const elapsed = Date.now() - body.startedAt;
    if (elapsed < Math.max(Number(env.MIN_FILL_MS) || 3000, 3000) || elapsed > 86_400_000) return reply({ ok: false, error: "too_fast" }, 400, echo);
    const ip = request.headers.get("CF-Connecting-IP") ?? "0.0.0.0";
    if (await rateLimited(ip, env, "bk", 4)) return reply({ ok: false, error: "rate_limited" }, 429, { ...echo, "Retry-After": "3600" });
    if (env.TURNSTILE_SECRET && (!body.turnstileToken || !(await verifyTurnstile(body.turnstileToken, ip, env)))) return reply({ ok: false, error: "spam_check" }, 403, echo);

    const s = await getSettings(env);
    if (!s.enabled) return reply({ ok: false, error: "booking_off" }, 503, echo);
    const start = Date.parse(body.slot);
    const now = Date.now();
    if (!Number.isFinite(start) || !generateSlots(s, now, await bookedList(env, now)).includes(start)) return reply({ ok: false, error: "unavailable" }, 409, echo);

    const key = keyFor(start, s.durationMin);
    const mine = randomHex(6);
    if (await env.FORMS_KV.get(key)) return reply({ ok: false, error: "taken" }, 409, echo);
    const record = { id: mine, name: cleanText(body.name, 80), email: body.email, topic: cleanText(body.topic, 60), notes: noControl(body.notes), createdAt: new Date().toISOString(), title: s.title };
    await env.FORMS_KV.put(key, JSON.stringify(record), { expirationTtl: Math.min(60 * 86_400, Math.max(120, Math.floor((start - now) / 1000) + 30 * 86_400)) });
    const back = await readJson<{ id?: string }>(key, env);
    if (!back || back.id !== mine) return reply({ ok: false, error: "taken" }, 409, echo); // someone else won the race

    const end = start + s.durationMin * 60_000;
    let notified = true;
    try {
      const err = await sendMail(env, {
        subject: `[tophcomm.systems] Booking: ${record.name.replace(/[\r\n]/g, " ")} - ${hostLabel(start)}`,
        text: `New booking from the website.\n\nWhen: ${hostLabel(start)}\n      (${new Date(start).toISOString()} UTC, ${s.durationMin} minutes)\nCall: ${s.title}\n\nName: ${record.name}\nEmail: ${record.email}\nTopic: ${record.topic || "(none)"}\n\nNotes:\n${record.notes || "(none)"}\n\nReply to this email to send the visitor the meeting link. Manage or cancel it in the console: ${env.ALLOWED_ORIGINS.split(",")[0].trim()}/console (Bookings).`,
        replyTo: record.email,
      });
      if (err) notified = false;
    } catch { notified = false; }
    await defer(ctx, afterBooking(env, { ref: mine, name: record.name, email: record.email, title: s.title, startMs: start, endMs: end, minutes: s.durationMin, when: hostLabel(start), followUps: body.followUps }));
    return reply({ ok: true, ref: mine, title: s.title, start: new Date(start).toISOString(), end: new Date(end).toISOString(), durationMin: s.durationMin, notified }, 200, echo);
  }

  return reply({ ok: false }, 404, echo);
}

// ----- admin -----
async function jsonBody(request: Request): Promise<Record<string, unknown> | null> {
  const raw = await request.text();
  if (raw.length > 20_000) return null;
  try { const v = JSON.parse(raw); return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null; } catch { return null; }
}

export async function handleBookingAdmin(request: Request, url: URL, env: BookingEnv, me: string, cors: Record<string, string>): Promise<Response | null> {
  if (!url.pathname.startsWith("/api/admin/booking")) return null;

  if (request.method === "GET" && url.pathname === "/api/admin/booking") {
    const now = Date.now();
    const list = await env.FORMS_KV.list({ prefix: PREFIX + "2", limit: 1000 });
    const rows = await Promise.all(list.keys.map(async (k) => {
      const b = parseKey(k.name);
      if (!b || b.start + b.dur * 60_000 < now - 86_400_000) return null;
      const v = await readJson<{ id?: string; name?: string; email?: string; topic?: string; notes?: string; createdAt?: string; title?: string }>(k.name, env);
      if (!v) return null;
      return { key: k.name, start: new Date(b.start).toISOString(), end: new Date(b.start + b.dur * 60_000).toISOString(), durationMin: b.dur, host: hostLabel(b.start), ref: v.id ?? "", name: v.name ?? "", email: v.email ?? "", topic: v.topic ?? "", notes: v.notes ?? "", createdAt: v.createdAt ?? "", title: v.title ?? "" };
    }));
    const bookings = rows.filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 200);
    return reply({ ok: true, settings: await getSettings(env), tzLabel: TZ_LABEL, bookings }, 200, cors);
  }

  if (request.method === "PUT" && url.pathname === "/api/admin/booking/settings") {
    const b = await jsonBody(request);
    if (!b) return reply({ ok: false, error: "bad_json" }, 400, cors);
    const s = sanitizeSettings(b);
    await env.FORMS_KV.put(SETTINGS_KEY, JSON.stringify(s));
    await audit(env, me, "booking_settings", s.enabled ? "on" : "off");
    return reply({ ok: true, settings: s }, 200, cors);
  }

  if (request.method === "POST" && url.pathname === "/api/admin/booking/cancel") {
    const b = await jsonBody(request);
    const key = typeof b?.key === "string" ? b.key : "";
    if (!KEY_RE.test(key)) return reply({ ok: false, error: "bad_key" }, 400, cors);
    await env.FORMS_KV.delete(key);
    await audit(env, me, "booking_cancelled", key.slice(3));
    return reply({ ok: true }, 200, cors);
  }

  return reply({ ok: false, error: "not_found" }, 404, cors);
}
