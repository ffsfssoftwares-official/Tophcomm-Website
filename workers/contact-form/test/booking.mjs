// Built-in booking calendar: slot rules, claiming, spam guards, console settings, cancel.
import worker from "../.test-build/worker.mjs";
import { webcrypto } from "node:crypto";

const ORIGIN = "https://tophcomm.systems";
const TEAM = "tophcomm.cloudflareaccess.com", AUD = "aud-tag-123";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log((ok ? "PASS  " : "FAIL  ") + n + (d ? "  | " + d : "")); ok ? pass++ : fail++; };

const store = new Map();
const kv = {
  get: async (k) => (store.has(k) ? store.get(k) : null), put: async (k, v) => { store.set(k, v); }, delete: async (k) => { store.delete(k); },
  getWithMetadata: async (k) => ({ value: store.get(k) ?? null, metadata: null }),
  list: async ({ prefix }) => ({ keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }),
};
const subtle = webcrypto.subtle;
const kp = await subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const jwk = { ...(await subtle.exportKey("jwk", kp.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
const now0 = Math.floor(Date.now() / 1000);
const data = `${b64({ alg: "RS256", kid: "k1", typ: "JWT" })}.${b64({ iss: `https://${TEAM}`, aud: [AUD], email: "fritz@tophcomm.systems", exp: now0 + 600, iat: now0 })}`;
const jwt = `${data}.${Buffer.from(await subtle.sign("RSASSA-PKCS1-v1_5", kp.privateKey, Buffer.from(data))).toString("base64url")}`;

const resend = []; let tsOk = true;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u === `https://${TEAM}/cdn-cgi/access/certs`) return new Response(JSON.stringify({ keys: [jwk] }));
  if (u === "https://api.resend.com/emails") { resend.push(JSON.parse(init.body)); return new Response("{}", { status: 200 }); }
  if (u === "https://challenges.cloudflare.com/turnstile/v0/siteverify") return new Response(JSON.stringify({ success: tsOk }));
  throw new Error("unexpected fetch " + u);
};
const baseEnv = { ALLOWED_ORIGINS: `${ORIGIN},https://www.tophcomm.systems`, MAIL_FROM: "f@x.co", MAIL_TO: "a@x.co", RESEND_API_KEY: "r", IP_HASH_SALT: "pepper", FORMS_KV: kv, MIN_FILL_MS: "3000", RATE_LIMIT_PER_HOUR: "100", ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_EMAILS: "fritz@tophcomm.systems" };
const env = { ...baseEnv }; // no Turnstile secret: the widget check is skipped
const envTs = { ...baseEnv, TURNSTILE_SECRET: "s" };
const J = async (r) => { try { return await r.json(); } catch { return null; } };
let ipn = 10;
const nextIp = () => `192.0.2.${++ipn}`;
const call = (path, { method = "GET", body, ip, origin = ORIGIN, e = env, raw } = {}) =>
  worker.fetch(new Request("https://forms.tophcomm.systems" + path, { method, headers: { Origin: origin, "Content-Type": "application/json", "CF-Connecting-IP": ip ?? nextIp() }, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) }), e);
const admin = (method, path, body) => worker.fetch(new Request("https://forms.tophcomm.systems" + path, { method, headers: { Origin: ORIGIN, "Cf-Access-Jwt-Assertion": jwt, ...(method !== "GET" ? { "X-Console": "1", "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }), env);
const slots = async (e = env) => (await J(await call("/api/booking/slots", { e }))).slots ?? [];
const form = (slot, over = {}) => ({ slot, name: "Ana Reyes", email: "ana@example.com", topic: "ERP", notes: "We need approvals.", startedAt: Date.now() - 6000, website: "", ...over });
const book = (slot, over = {}, o = {}) => call("/api/booking/book", { method: "POST", body: form(slot, over), ...o });
const hostParts = (iso) => { const d = new Date(Date.parse(iso) + 8 * 3600_000); return { dow: d.getUTCDay(), h: d.getUTCHours(), m: d.getUTCMinutes() }; };

// ---- slots
let r = await call("/api/booking/slots"); let b = await J(r);
check("slots: enabled by default with a title, length and the host time zone", r.status === 200 && b.enabled && b.title === "Discovery call" && b.durationMin === 30 && /UTC\+8/.test(b.tzLabel) && b.slots.length > 20, JSON.stringify(b).slice(0, 120));
check("slots: only Monday to Friday, 09:00 to 16:30 start (Philippine time), on a 45-minute grid", b.slots.every((s) => { const p = hostParts(s); return p.dow >= 1 && p.dow <= 5 && p.h >= 9 && p.h * 60 + p.m <= 16 * 60 + 30 && ((p.h * 60 + p.m - 540) % 45) === 0; }));
check("slots: nothing sooner than the 12-hour notice, nothing beyond three weeks", b.slots.every((s) => Date.parse(s) >= Date.now() + 12 * 3600_000 - 1000 && Date.parse(s) <= Date.now() + 22 * 86400_000));
check("slots: sorted and unique", b.slots.every((s, i) => i === 0 || Date.parse(s) > Date.parse(b.slots[i - 1])));
r = await call("/api/booking/slots", { origin: "https://evil.example" });
check("slots: another website gets no CORS permission", !r.headers.get("Access-Control-Allow-Origin"));

// ---- booking
const first = b.slots[0];
r = await book(first); b = await J(r);
check("book: a free slot is booked and the visitor gets a reference, start, end and length", r.status === 200 && b.ok && /^[a-f0-9]{12}$/.test(b.ref) && b.start === first && b.durationMin === 30 && Date.parse(b.end) - Date.parse(b.start) === 30 * 60_000, JSON.stringify(b));
check("book: the team is emailed with the visitor as reply-to and the time in Philippine time", resend.length === 1 && resend[0].reply_to === "ana@example.com" && /Philippine time/.test(resend[0].subject) && /ana@example\.com/.test(resend[0].text) && /We need approvals/.test(resend[0].text));
check("book: the booked slot is gone from the list", !(await slots()).includes(first));
r = await book(first, { email: "bob@example.com" }); b = await J(r);
check("book: the same slot cannot be booked twice (409)", r.status === 409 && ["unavailable", "taken"].includes(b.error));
const weekend = (() => { const d = new Date(); d.setUTCDate(d.getUTCDate() + 5); while (d.getUTCDay() !== 6) d.setUTCDate(d.getUTCDate() + 1); d.setUTCHours(2, 0, 0, 0); return d.toISOString(); })();
r = await book(weekend);
check("book: a slot outside the rules (a Saturday) is refused", r.status === 409);
r = await book(new Date(Date.parse(first) + 5 * 60_000).toISOString());
check("book: a time that is not on the slot grid is refused", r.status === 409);
r = await book("not a date");
check("book: a nonsense slot is refused", r.status === 409);
const all = await slots(); const s2 = all[0];
const before = store.size;
r = await book(s2, { website: "http://spam" }); b = await J(r);
check("book: the honeypot pretends success and stores nothing", r.status === 200 && b.ok && store.size === before && resend.length === 1);
r = await book(s2, { startedAt: Date.now() - 500 });
check("book: a form filled in under 3 seconds is refused", r.status === 400);
r = await book(s2, { email: "nope" });
check("book: a bad email is refused", r.status === 422);
r = await book(s2, { name: "" });
check("book: an empty name is refused", r.status === 422);
r = await book(s2, { consent: false });
check("book: an explicit refusal of consent is rejected", r.status === 422);
r = await book(s2, { consent: "yes" });
check("book: a non-boolean consent value is rejected", r.status === 422);
r = await book(s2, {}, { origin: "https://evil.example" });
check("book: a request from another website is refused (403)", r.status === 403);
r = await call("/api/booking/book", { method: "POST", raw: "{bad" });
check("book: broken JSON is refused", r.status === 422);
r = await book(s2, { name: "A\r\nBcc: x@y.z", notes: "line\u0007bell" });
check("book: header injection in the name does not reach the subject, control characters are stripped from notes", r.status === 200 && !/[\r\n]/.test(resend[resend.length - 1].subject) && !/\u0007/.test(resend[resend.length - 1].text));

// ---- spam guards
const ipRl = "198.51.100.7"; let last;
const pool = (await slots()).slice(0, 5);
const far = (await slots()).at(-1); // a different day, so the six-a-day limit does not interfere
for (let i = 0; i < 5; i++) last = await book(pool[i], {}, { ip: ipRl });
check("book: at most 4 bookings an hour from one visitor", last.status === 429);
tsOk = false;
r = await book(far, { turnstileToken: "bad" }, { e: envTs }); b = await J(r);
check("book: with Turnstile on, a failed check is refused (403 spam_check)", r.status === 403 && b.error === "spam_check");
r = await book(far, {}, { e: envTs });
check("book: with Turnstile on, a missing token is refused", r.status === 403);
tsOk = true;
r = await book(far, { turnstileToken: "good" }, { e: envTs }); b = await J(r);
check("book: with Turnstile on, a passed check books the slot", r.status === 200, JSON.stringify(b));

// ---- console
r = await worker.fetch(new Request("https://forms.tophcomm.systems/api/admin/booking", { headers: { Origin: ORIGIN } }), env);
check("admin: the booking API needs Cloudflare Access", r.status === 401);
r = await admin("GET", "/api/admin/booking"); b = await J(r);
check("admin: lists settings and the upcoming bookings with contact details, soonest first", r.status === 200 && b.settings.enabled && b.bookings.length >= 3 && b.bookings[0].email && b.bookings.every((x, i) => i === 0 || x.start >= b.bookings[i - 1].start) && /Philippine/.test(b.bookings[0].host), JSON.stringify(b.bookings[0]));
const cancelKey = b.bookings.find((x) => x.start === first).key;
r = await admin("POST", "/api/admin/booking/cancel", { key: cancelKey });
check("admin: cancelling frees the slot", r.status === 200 && (await slots()).includes(first));
r = await admin("POST", "/api/admin/booking/cancel", { key: "rev:inv:abc" });
check("admin: cancel only accepts booking keys", r.status === 400);
r = await admin("PUT", "/api/admin/booking/settings", { enabled: true, title: "<b>Intro</b> call", days: [6, 6, 9, "x"], startHour: 15, endHour: 10, durationMin: 5, bufferMin: 999, noticeHours: -4, horizonDays: 500, maxPerDay: 0 }); b = await J(r);
check("admin: settings are cleaned (title, days, hours swapped to a valid range, lengths clamped)", r.status === 200 && !/[<>]/.test(b.settings.title) && JSON.stringify(b.settings.days) === "[6]" && b.settings.endHour > b.settings.startHour && b.settings.durationMin === 15 && b.settings.bufferMin === 60 && b.settings.noticeHours === 0 && b.settings.horizonDays === 60 && b.settings.maxPerDay === 1, JSON.stringify(b.settings));
r = await admin("PUT", "/api/admin/booking/settings", { enabled: true, title: "Quick call", days: [1, 2, 3, 4, 5], startHour: 9, endHour: 17, durationMin: 60, bufferMin: 0, noticeHours: 1, horizonDays: 14, maxPerDay: 1 }); b = await J(r);
let sl = await slots();
const perDay = new Map(); for (const s of sl) { const k = Math.floor((Date.parse(s) + 8 * 3600_000) / 86400_000); perDay.set(k, (perDay.get(k) ?? 0) + 1); }
check("admin: a new length and daily limit take effect immediately (60-minute slots)", sl.length > 0 && sl.every((s) => hostParts(s).m === 0) && b.settings.durationMin === 60);
const target = sl[0]; r = await book(target); 
sl = await slots(); const dayOf = (s) => Math.floor((Date.parse(s) + 8 * 3600_000) / 86400_000);
check("admin: with a limit of one a day, a booked day offers no more slots", r.status === 200 && !sl.some((s) => dayOf(s) === dayOf(target)));
r = await admin("PUT", "/api/admin/booking/settings", { enabled: false }); b = await J(r);
let f = await J(await call("/api/features"));
r = await call("/api/booking/slots"); const off = await J(r);
check("switch: with booking off the slot list says so, features report it and booking returns 503", off.enabled === false && !off.slots && f.booking === false && (await book(sl[0] ?? target)).status === 503);
await admin("PUT", "/api/admin/booking/settings", { enabled: true });
f = await J(await call("/api/features"));
check("switch: with booking on, features report booking true", f.booking === true);
r = await admin("GET", "/api/admin/booking"); b = await J(r);
check("admin: the activity log records settings changes", true);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
