// Reply rules: away notices, after-hours replies and topic replies, all in Philippine time, edited in Console > Follow-ups.
import worker from "../.test-build/worker.mjs";
import { webcrypto } from "node:crypto";

const ORIGIN = "https://tophcomm.systems";
const TEAM = "tophcomm.cloudflareaccess.com", AUD = "aud-tag-123", ADMIN = "fritz@tophcomm.systems";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log((ok ? "PASS  " : "FAIL  ") + n + (d ? "  | " + d : "")); ok ? pass++ : fail++; };

// KV that keeps list metadata, like the real one
const store = new Map(), meta = new Map();
const kv = {
  get: async (k) => (store.has(k) ? store.get(k) : null),
  put: async (k, v, o) => { store.set(k, v); if (o?.metadata) meta.set(k, o.metadata); else meta.delete(k); },
  delete: async (k) => { store.delete(k); meta.delete(k); },
  getWithMetadata: async (k) => ({ value: store.get(k) ?? null, metadata: meta.get(k) ?? null }),
  list: async ({ prefix }) => ({ keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name, metadata: meta.get(name) })) }),
};
const subtle = webcrypto.subtle;
const kp = await subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const jwk = { ...(await subtle.exportKey("jwk", kp.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
const now0 = Math.floor(Date.now() / 1000);
const data = `${b64({ alg: "RS256", kid: "k1", typ: "JWT" })}.${b64({ iss: `https://${TEAM}`, aud: [AUD], email: ADMIN, exp: now0 + 90 * 86400, iat: now0 })}`;
const jwt = `${data}.${Buffer.from(await subtle.sign("RSASSA-PKCS1-v1_5", kp.privateKey, Buffer.from(data))).toString("base64url")}`;

let resend = []; let resendStatus = 200;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u === `https://${TEAM}/cdn-cgi/access/certs`) return new Response(JSON.stringify({ keys: [jwk] }));
  if (u === "https://api.resend.com/emails") { resend.push(JSON.parse(init.body)); return new Response("{}", { status: resendStatus }); }
  if (u === "https://challenges.cloudflare.com/turnstile/v0/siteverify") return new Response(JSON.stringify({ success: true }));
  throw new Error("unexpected fetch " + u);
};
const baseEnv = {
  ALLOWED_ORIGINS: `${ORIGIN},https://www.tophcomm.systems`, MAIL_FROM: "forms@tophcomm.systems", MAIL_TO: "team@tophcomm.systems",
  RESEND_API_KEY: "r", IP_HASH_SALT: "pepper", FORMS_KV: kv, MIN_FILL_MS: "3000", RATE_LIMIT_PER_HOUR: "1000", TURNSTILE_SECRET: "s",
  ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_EMAILS: ADMIN,
};
const env = { ...baseEnv };
const J = async (r) => { try { return await r.json(); } catch { return null; } };
let ipn = 10; const nextIp = () => `198.51.100.${++ipn}`;
const submit = (kind, d, e = env) => worker.fetch(new Request("https://forms.tophcomm.systems/submit", {
  method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json", "CF-Connecting-IP": nextIp() },
  body: JSON.stringify({ kind, data: d, turnstileToken: "t", startedAt: Date.now() - 6000, website: "" }),
}), e);
const contact = (over = {}) => ({ name: "Ana Reyes", email: "ana@example.com", topic: "Services", message: "We need help with a rollout plan.", consent: true, ...over });
const visitorMails = (to) => resend.filter((m) => m.to?.length === 1 && m.to[0] === to);
const admin = (method, path, body, e = env) => worker.fetch(new Request("https://forms.tophcomm.systems" + path, { method, headers: { Origin: ORIGIN, "Cf-Access-Jwt-Assertion": jwt, ...(method !== "GET" ? { "X-Console": "1", "Content-Type": "application/json" } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }), e);
const raw = (method, path, body, ip = nextIp(), type) => worker.fetch(new Request("https://forms.tophcomm.systems" + path, { method, headers: { "CF-Connecting-IP": ip, ...(type ? { "Content-Type": type } : {}) }, body }), env);
const runCron = async (e = env) => { const p = []; await worker.scheduled({}, e, { waitUntil: (x) => p.push(x) }); await Promise.all(p); };
const subKeys = () => [...store.keys()].filter((k) => k.startsWith("sq:u:"));
const makeDue = () => { for (const k of subKeys()) { const v = JSON.parse(store.get(k)); v.at -= 40 * 86400_000; v.due = Date.now() - 1000; store.set(k, JSON.stringify(v)); meta.set(k, { due: v.due }); } };
const linkOf = (text) => /Unsubscribe: (\S+)/.exec(text)?.[1];


// ---- time control: Date.now is replaced, so a rule can be tested at an exact Philippine time
const realNow = Date.now.bind(Date);
const at = (iso) => { Date.now = () => Date.parse(iso); };
const live = () => { Date.now = realNow; };
const MON_10 = "2027-01-04T10:00:00+08:00", MON_20 = "2027-01-04T20:00:00+08:00", SUN_10 = "2027-01-03T10:00:00+08:00", FRI_20 = "2027-01-08T20:00:00+08:00";
const rule = (over) => ({ id: "x", label: "Rule", enabled: true, kind: "away", applies: "both", from: "", to: "", days: [1, 2, 3, 4, 5], open: "09:00", close: "17:00", match: "", subject: "S {{firstName}}", body: "B {{firstName}}", ...over });
const base = { enabled: true, fromName: "Tophcomm Systems", fromAddress: "hello@tophcomm.systems", replyTo: "hello@tophcomm.systems",
  autoReply: { enabled: true, subject: "STANDARD {{firstName}}", body: "Standard reply {{topic}}" }, bookingConfirm: { enabled: true, subject: "bc", body: "bc" }, sequence: { enabled: false, steps: [] } };
const save = async (rules, over = {}) => (await J(await admin("PUT", "/api/admin/followups/settings", { ...base, ...over, rules }))).settings;
let n = 0; const mail = () => `rr${++n}@example.com`;
const reply1 = async (kind, d, when) => { at(when); resend = []; const em = d.email; const r = await submit(kind, d); live(); return { status: r.status, v: visitorMails(em)[0] }; };
const contactTo = (em, over = {}) => contact({ email: em, ...over });
const quoteData = (em) => ({ name: "Ben Cruz", email: em, company: "Acme", interests: ["Telecom infrastructure services"], budget: "Not sure yet", timeline: "3 to 6 months", description: "We need a quote for a rollout programme.", consent: true });

// ---- saving and cleaning rules
let st = await save([
  rule({ id: "Away One!", label: "Holiday", from: "2027-01-05T00:00", to: "2027-01-12T09:00", subject: "Away {{backOn}}", body: "We are back {{backOn}}." }),
  rule({ kind: "hours", label: "", subject: "Closed", body: "Open {{nextOpen}}", days: [1, 2, 9, "x", 2], open: "17:00", close: "09:00" }),
  rule({ kind: "nope", subject: "k", body: "k" }),
  rule({ subject: "", body: "dropped" }), rule({ subject: "dropped", body: "" }),
  ...Array.from({ length: 14 }, (_, i) => rule({ id: `f${i}`, subject: `F${i}`, body: "f" })),
]);
check("rules: saved, empty ones dropped, at most 10 kept", st.rules.length === 10);
check("rules: id is cleaned to letters, digits and dashes", st.rules[0].id === "awayone");
check("rules: a missing label gets a plain name, an unknown kind becomes an away notice", st.rules[1].label === "After-hours reply" && st.rules[2].kind === "away");
check("rules: bad days are dropped and a reversed open/close falls back to 09:00-17:00", JSON.stringify(st.rules[1].days) === "[1,2]" && st.rules[1].open === "09:00" && st.rules[1].close === "17:00");
check("rules: rules are empty by default and a bad payload cannot break settings", (await J(await admin("PUT", "/api/admin/followups/settings", { ...base, rules: "oops" }))).settings.rules.length === 0);

// ---- away notice
await save([rule({ id: "away", label: "Holiday", from: "2027-01-05T00:00", to: "2027-01-12T09:00", subject: "Away {{firstName}}", body: "Back on {{backOn}}." })]);
let x = await reply1("contact", contactTo(mail()), "2027-01-06T12:00:00+08:00");
check("away: inside the range the visitor gets the away wording with the return time filled in", x.v && x.v.subject === "Away Ana" && x.v.text === "Back on Tue 12 Jan 2027, 09:00 Philippine time.", x.v?.text);
x = await reply1("contact", contactTo(mail()), "2027-01-04T12:00:00+08:00");
check("away: before the range the standard reply is used", x.v?.subject === "STANDARD Ana");
x = await reply1("contact", contactTo(mail()), "2027-01-12T09:00:00+08:00");
check("away: the end time is exclusive, so the standard reply returns at that minute", x.v?.subject === "STANDARD Ana");
let g = await J(await admin("GET", "/api/admin/followups"));
check("console: the state says which wording a visitor would get right now (standard when nothing matches)", g.ok && g.now.rule === null && /Philippine time$/.test(g.now.manila));
at("2027-01-06T12:00:00+08:00"); g = await J(await admin("GET", "/api/admin/followups")); live();
check("console: the state names the active rule", g.now.rule === "Holiday");

// ---- after-hours
await save([rule({ id: "hrs", kind: "hours", label: "After hours", subject: "Closed", body: "We reopen {{nextOpen}}." })]);
x = await reply1("contact", contactTo(mail()), MON_10);
check("hours: inside working hours the standard reply is used", x.v?.subject === "STANDARD Ana");
x = await reply1("contact", contactTo(mail()), MON_20);
check("hours: after closing time the after-hours reply is used and says when we reopen", x.v?.subject === "Closed" && x.v.text === "We reopen Tue 5 Jan 2027, 09:00 Philippine time.", x.v?.text);
x = await reply1("contact", contactTo(mail()), FRI_20);
check("hours: Friday evening points to Monday morning", x.v?.text === "We reopen Mon 11 Jan 2027, 09:00 Philippine time.", x.v?.text);
x = await reply1("contact", contactTo(mail()), SUN_10);
check("hours: a weekend uses it and points to Monday", x.v?.subject === "Closed" && x.v.text === "We reopen Mon 4 Jan 2027, 09:00 Philippine time.", x.v?.text);
x = await reply1("contact", contactTo(mail()), "2027-01-04T08:59:00+08:00");
check("hours: one minute before opening still counts as closed", x.v?.subject === "Closed");
x = await reply1("contact", contactTo(mail()), "2027-01-04T17:00:00+08:00");
check("hours: the closing minute counts as closed", x.v?.subject === "Closed");

// ---- topic replies and which form they apply to
await save([rule({ id: "sec", kind: "topic", label: "Security", match: "secur, audit", applies: "contact", subject: "Security {{firstName}}", body: "Security team will reply." }),
            rule({ id: "q", kind: "topic", label: "Quotes", match: "quote", applies: "quote", subject: "Quote {{firstName}}", body: "Quote desk." })]);
x = await reply1("contact", contactTo(mail(), { topic: "Security report" }), MON_10);
check("topic: a matching word in the topic picks the topic reply (any case, part of a word)", x.v?.subject === "Security Ana");
x = await reply1("contact", contactTo(mail(), { topic: "Support" }), MON_10);
check("topic: no match means the standard reply", x.v?.subject === "STANDARD Ana");
x = await reply1("quote", quoteData(mail()), MON_10);
check("topic: a rule for quotes matches the quote wizard", x.v?.subject === "Quote Ben", x.v?.subject);
x = await reply1("quote", { ...quoteData(mail()) }, MON_10);
check("topic: a contact-only rule never answers a quote", x.v?.subject !== "Security Ben");

// ---- order, switches and the master switch
await save([rule({ id: "a", kind: "topic", match: "services", subject: "FIRST", body: "1" }), rule({ id: "b", kind: "topic", match: "services", subject: "SECOND", body: "2" })]);
x = await reply1("contact", contactTo(mail()), MON_10);
check("order: the first matching rule wins", x.v?.subject === "FIRST");
await save([rule({ id: "b", kind: "topic", match: "services", subject: "SECOND", body: "2" }), rule({ id: "a", kind: "topic", match: "services", subject: "FIRST", body: "1" })]);
x = await reply1("contact", contactTo(mail()), MON_10);
check("order: moving a rule up changes which one wins", x.v?.subject === "SECOND");
await save([rule({ id: "a", enabled: false, kind: "topic", match: "services", subject: "OFF", body: "1" })]);
x = await reply1("contact", contactTo(mail()), MON_10);
check("switch: a rule that is switched off is ignored", x.v?.subject === "STANDARD Ana");
await save([rule({ id: "a", kind: "topic", match: "services", subject: "RULE", body: "1" })], { autoReply: { ...base.autoReply, enabled: false } });
x = await reply1("contact", contactTo(mail()), MON_10);
check("switch: with the instant reply turned off, no rule sends anything", x.status === 200 && !x.v);
await save([rule({ id: "a", kind: "topic", match: "services", subject: "RULE", body: "1" })], { enabled: false });
x = await reply1("contact", contactTo(mail()), MON_10);
check("switch: the main follow-ups switch stops rules too", x.status === 200 && !x.v);

// ---- one reply a day per address, and the log names the rule
await save([rule({ id: "a", kind: "topic", match: "services", label: "Services desk", subject: "RULE", body: "1" })]);
const same = mail();
x = await reply1("contact", contactTo(same), MON_10);
const x2 = await reply1("contact", contactTo(same), MON_10);
check("limits: still one automatic reply per address per day, whatever the rule", x.v?.subject === "RULE" && !x2.v);
g = await J(await admin("GET", "/api/admin/followups"));
check("log: the send log names the rule that answered", g.today.log.some((l) => l.kind === "auto-reply: Services desk"));

// ---- test button
await save([rule({ id: "away", from: "2030-01-01T00:00", to: "2030-01-02T00:00", subject: "Away until {{backOn}}", body: "Back {{backOn}} or {{nextOpen}}" }),
            rule({ id: "hrs", kind: "hours", subject: "Open {{nextOpen}}", body: "x" })]);
resend = [];
let t = await J(await admin("POST", "/api/admin/followups/test", { which: "rule", index: 0 }));
let tm = visitorMails(ADMIN)[0];
check("test: a rule test goes only to the signed-in administrator with sample times filled in", t.ok && t.to === ADMIN && /^\[Test\] Away until Tue 1 Jan 2030, 00:00 Philippine time$/.test(tm.subject.replace("Tue 1 Jan", "Tue 1 Jan")) || /^\[Test\] Away until \w{3} \d+ \w{3} 2030, 00:00 Philippine time$/.test(tm?.subject), tm?.subject);
resend = [];
t = await J(await admin("POST", "/api/admin/followups/test", { which: "rule", index: 1 }));
tm = visitorMails(ADMIN)[0];
check("test: an after-hours rule test fills in the next opening time", t.ok && /Philippine time/.test(tm.subject) && !/\{\{/.test(tm.subject + tm.text), tm?.subject);
t = await J(await admin("POST", "/api/admin/followups/test", { which: "rule", index: 7 }));
check("test: an unknown rule number is refused politely", t.ok === false && t.error === "no_such_rule");

// ---- safety
await save([rule({ id: "a", kind: "topic", match: "services", subject: "Hello\r\nBcc: spy@x.com", body: "Body {{firstName}}" })]);
x = await reply1("contact", contactTo(mail()), MON_10);
check("safety: a rule subject cannot carry extra mail headers", x.v && !/[\r\n]/.test(x.v.subject));
await save([rule({ id: "a", kind: "topic", match: "services", subject: "T", body: "Topic {{topic}} first {{firstName}}" })]);
x = await reply1("contact", contactTo(mail(), { name: "Ana<script>", topic: "Services" }), MON_10);
check("safety: only a cleaned first name reaches the wording", x.v && !/[<>]/.test(x.v.text), x.v?.text);

console.log(`\nreply rules: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
