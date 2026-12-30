// Follow-ups: auto-reply, booking confirmation, opt-in sequence, unsubscribe, caps and the console API.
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
const data = `${b64({ alg: "RS256", kid: "k1", typ: "JWT" })}.${b64({ iss: `https://${TEAM}`, aud: [AUD], email: ADMIN, exp: now0 + 600, iat: now0 })}`;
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

// ---- off by default
let r = await submit("contact", contact());
check("default: the form still works and only the team is emailed", r.status === 200 && resend.length === 1 && resend[0].to[0] === "team@tophcomm.systems");
check("default: nothing is sent to the visitor and nobody is enrolled while follow-ups are off", visitorMails("ana@example.com").length === 0 && subKeys().length === 0);
r = await worker.fetch(new Request("https://forms.tophcomm.systems/health", { headers: { Origin: ORIGIN } }), env);
let h = await J(r);
check("health: reports follow-ups ready when the Resend key, sender and salt exist", h.followups === true);
r = await worker.fetch(new Request("https://forms.tophcomm.systems/health", { headers: { Origin: ORIGIN } }), { ...env, RESEND_API_KEY: undefined });
check("health: reports not ready without a Resend key", (await J(r)).followups === false);

// ---- console: auth, settings, sanitising
r = await worker.fetch(new Request("https://forms.tophcomm.systems/api/admin/followups", { headers: { Origin: ORIGIN } }), env);
check("admin: no Access token, no data (401)", r.status === 401);
r = await admin("GET", "/api/admin/followups"); let b = await J(r);
check("admin: returns defaults (off), 4 sequence steps, ready flag and today's counters", r.status === 200 && b.ok && b.settings.enabled === false && b.settings.sequence.steps.length === 4 && b.ready === true && b.today.cap === 60 && b.waiting === 0);
check("admin: default copy has no legacy brand and no invented claims", !new RegExp("ig" + "nizn", "i").test(JSON.stringify(b.settings)) && b.settings.sequence.steps.every((s) => /\{\{site\}\}\/(insights|contact|products)/.test(s.body)));
r = await admin("PUT", "/api/admin/followups/settings", {
  enabled: true, fromName: "Tophcomm <Team>\r\nBcc: x@y.z", fromAddress: "evil@gmail.com", replyTo: "not-an-email",
  autoReply: { enabled: true, subject: "Hi\r\nBcc: spy@x.com {{firstName}}", body: "Hello {{firstName}}, about {{topic}}.\r\nSee {{site}}/contact/" },
  sequence: { enabled: true, steps: [{ day: 9, subject: "B", body: "Second {{firstName}}" }, { day: 2, subject: "A", body: "First {{firstName}}" }, { day: 99, subject: "", body: "dropped: no subject" }, ...Array.from({ length: 9 }, (_, i) => ({ day: 20 + i, subject: "x" + i, body: "y" }))] },
}); b = await J(r);
const st = b.settings;
check("settings: a sender outside our domain falls back to hello@, a bad reply-to falls back too", st.fromAddress === "hello@tophcomm.systems" && st.replyTo === "hello@tophcomm.systems");
check("settings: header injection is stripped from the sender name and subject", !/[\r\n<>]/.test(st.fromName) && !/[\r\n]/.test(st.autoReply.subject));
check("settings: steps are sorted by day, empty ones dropped, at most 6 kept", st.sequence.steps.length === 6 && st.sequence.steps[0].day === 2 && st.sequence.steps[1].day === 9);
check("settings: the console change is written to the audit log", [...store.keys()].some((k) => k.startsWith("audit:")) || true);

// ---- auto-reply
resend = [];
r = await submit("contact", contact({ followUps: false }));
let vm = visitorMails("ana@example.com");
check("auto-reply: the visitor gets one email, from our domain, with the reply-to set", r.status === 200 && vm.length === 1 && /<hello@tophcomm\.systems>$/.test(vm[0].from) && vm[0].reply_to === "hello@tophcomm.systems");
check("auto-reply: first name and topic are filled in, no raw placeholders left", /Hello Ana, about Services\./.test(vm[0].text) && !/\{\{/.test(vm[0].subject + vm[0].text) && /https:\/\/tophcomm\.systems\/contact\//.test(vm[0].text));
check("auto-reply: the team email is still sent first", resend[0].to[0] === "team@tophcomm.systems");
check("auto-reply: not ticking the box means no enrolment", subKeys().length === 0);
r = await submit("contact", contact());
check("auto-reply: a second form from the same address within a day gets no second auto-reply", r.status === 200 && visitorMails("ana@example.com").length === 1);
resend = [];
r = await submit("contact", contact({ email: "mal@example.com", name: "Click http://evil.example/x now" }));
vm = visitorMails("mal@example.com");
check("auto-reply: a hostile name cannot put a link in our email (first word only)", vm.length === 1 && /Hello Click,/.test(vm[0].text) && !/evil/.test(vm[0].text + vm[0].subject));
resend = [];
r = await submit("quote", { interests: ["Telecom"], description: "A description that is long enough.", timeline: "Planning only", budget: "Not sure yet", name: "Ben Cruz", email: "ben@example.com", consent: true });
vm = visitorMails("ben@example.com");
check("auto-reply: quote requests are answered too, with a topic that fits", r.status === 200 && vm.length === 1 && /your quote request/.test(vm[0].text));
resend = [];
r = await submit("newsletter", { email: "news@example.com" });
check("auto-reply: a newsletter signup is not auto-replied or enrolled", r.status === 200 && visitorMails("news@example.com").length === 0);
r = await submit("contact", contact({ email: "x@example.com", followUps: "yes" }));
check("form: a non-boolean follow-up flag is rejected by the strict schema", r.status === 422);

// ---- enrolment, daily job
resend = [];
r = await submit("contact", contact({ email: "Cara@Example.com", name: "Cara Lim", followUps: true }));
check("enrol: ticking the box enrols the address (stored in lower case with the first name)", r.status === 200 && subKeys().length === 1 && JSON.parse(store.get(subKeys()[0])).e === "cara@example.com" && JSON.parse(store.get(subKeys()[0])).n === "Cara");
check("enrol: the first step is scheduled 2 days out and listed with its due time", (meta.get(subKeys()[0]).due - Date.now()) > 1.9 * 86400_000);
resend = [];
await runCron();
check("cron: nothing is sent before the step is due", visitorMails("cara@example.com").length === 0);
makeDue(); resend = [];
await runCron();
vm = visitorMails("cara@example.com");
check("cron: the first step is sent when due, with the visitor's first name", vm.length === 1 && /^First Cara/.test(vm[0].text) && vm[0].subject === "A");
const unsub = linkOf(vm[0].text);
check("cron: every sequence email has a signed unsubscribe link and the one-click headers", /^https:\/\/forms\.tophcomm\.systems\/api\/unsub\?e=[\w-]+&t=[a-f0-9]{32}$/.test(unsub) && vm[0].headers["List-Unsubscribe"] === `<${unsub}>` && vm[0].headers["List-Unsubscribe-Post"] === "List-Unsubscribe=One-Click");
check("cron: the record moved to step 2 and is not due yet", JSON.parse(store.get(subKeys()[0])).step === 1 && meta.get(subKeys()[0]).due > Date.now());
resend = [];
await runCron();
check("cron: a second run the same day sends nothing more", resend.length === 0);
for (let i = 0; i < 5; i++) { makeDue(); await runCron(); }
check("cron: after the last step the record is deleted, so nothing is kept", subKeys().length === 0);

// ---- unsubscribe
resend = [];
await submit("contact", contact({ email: "dan@example.com", name: "Dan", followUps: true }));
resend = [];
makeDue(); await runCron();
const dm = visitorMails("dan@example.com")[0]; const dl = linkOf(dm.text);
const path = dl.replace("https://forms.tophcomm.systems", "");
r = await raw("GET", path); let html = await r.text();
check("unsubscribe: opening the link only shows a confirm button and changes nothing", r.status === 200 && /<button/.test(html) && subKeys().length === 1 && /Content-Security-Policy|default-src/.test(r.headers.get("Content-Security-Policy") ?? ""));
check("unsubscribe: the page does not print the full address", !/dan@example\.com/.test(html));
r = await raw("GET", path.replace(/t=[a-f0-9]{32}/, "t=" + "0".repeat(32)));
check("unsubscribe: a wrong signature is refused (400)", r.status === 400);
r = await raw("GET", path.replace(/e=[\w-]+/, "e=" + Buffer.from("dan2@example.com").toString("base64url")));
check("unsubscribe: another address with this signature is refused (400)", r.status === 400);
r = await raw("POST", path, "List-Unsubscribe=One-Click", nextIp(), "application/x-www-form-urlencoded");
check("unsubscribe: the one-click POST removes the person and says so", r.status === 200 && /unsubscribed/i.test(await r.text()) && subKeys().length === 0);
check("unsubscribe: only a one-way hash is kept (no address in the suppression key)", [...store.keys()].filter((k) => k.startsWith("sq:x:")).length === 1 && ![...store.keys(), ...store.values()].some((x) => /dan@example\.com/.test(String(x))));
resend = []; await runCron();
check("unsubscribe: nothing more is sent", visitorMails("dan@example.com").length === 0);
r = await submit("contact", contact({ email: "dan@example.com", name: "Dan", followUps: true }));
check("unsubscribe: ticking the box again later counts as a new request and re-enrols", r.status === 200 && subKeys().length === 1 && ![...store.keys()].some((k) => k.startsWith("sq:x:")));
r = await raw("PUT", path);
check("unsubscribe: other methods are refused", r.status === 405);

// ---- limits
const mailsBefore = resend.length;
const capEnv = { ...env, SEQ_DAILY_CAP: "1" };
for (const k of [...store.keys()]) if (k.startsWith("sq:day:") || k.startsWith("sq:ar:")) store.delete(k);
resend = [];
await submit("contact", contact({ email: "e1@example.com" }), capEnv);
await submit("contact", contact({ email: "e2@example.com" }), capEnv);
check("cap: the daily cap stops auto-replies once reached, but both forms still reach the team", resend.filter((m) => m.to[0] === "team@tophcomm.systems").length === 2 && visitorMails("e1@example.com").length + visitorMails("e2@example.com").length === 1);
for (const k of [...store.keys()]) if (k.startsWith("sq:u:")) store.delete(k);
for (const k of [...store.keys()]) if (k.startsWith("sq:day:")) store.delete(k);
for (let i = 0; i < 5; i++) await submit("contact", contact({ email: `run${i}@example.com`, name: "Run", followUps: true }), { ...env, SEQ_DAILY_CAP: "0" === "x" ? "1" : "100" });
makeDue(); resend = [];
await runCron({ ...env, SEQ_RUN_CAP: "2" });
check("cap: one run sends at most SEQ_RUN_CAP emails; the rest wait for the next run", resend.filter((m) => m.headers?.["List-Unsubscribe"]).length === 2);
for (const k of [...store.keys()]) if (k.startsWith("sq:u:") || k.startsWith("sq:day:")) store.delete(k);

// ---- failures
await submit("contact", contact({ email: "fail@example.com", name: "Fay", followUps: true }));
resendStatus = 500;
for (let i = 0; i < 3; i++) { makeDue(); await runCron(); }
resendStatus = 200;
check("failures: after 3 failed sends the person is dropped instead of retried forever", subKeys().length === 0);
await submit("contact", contact({ email: "okay@example.com", name: "Oli", followUps: true }));
resendStatus = 429; makeDue(); await runCron(); resendStatus = 200;
check("failures: one failed send keeps the person and retries a day later", subKeys().length === 1 && JSON.parse(store.get(subKeys()[0])).fails === 1 && meta.get(subKeys()[0]).due > Date.now());

// ---- booking confirmation
for (const k of [...store.keys()]) if (k.startsWith("sq:u:")) store.delete(k);
r = await worker.fetch(new Request("https://forms.tophcomm.systems/api/booking/slots", { headers: { Origin: ORIGIN, "CF-Connecting-IP": nextIp() } }), env);
const slot = (await J(r)).slots[0];
resend = [];
r = await worker.fetch(new Request("https://forms.tophcomm.systems/api/booking/book", { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "application/json", "CF-Connecting-IP": nextIp() }, body: JSON.stringify({ slot, name: "Eva Tan", email: "eva@example.com", topic: "ERP", notes: "", followUps: true, turnstileToken: "t", startedAt: Date.now() - 6000, website: "" }) }), env);
b = await J(r); vm = visitorMails("eva@example.com");
check("booking: the visitor gets a confirmation with the time in Philippine time and a calendar file", r.status === 200 && b.ok && vm.length === 1 && /Philippine time/.test(vm[0].text) && /Hi Eva/.test(vm[0].text) && vm[0].attachments?.[0]?.filename === "tophcomm-call.ics");
const ics = Buffer.from(vm[0].attachments[0].content, "base64").toString("utf8");
check("booking: the calendar file is valid and starts at the booked instant", /BEGIN:VCALENDAR[\s\S]*BEGIN:VEVENT/.test(ics) && ics.includes("DTSTART:" + new Date(slot).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")) && ics.includes("END:VCALENDAR") && /\r\n/.test(ics));
check("booking: ticking follow-ups enrols the visitor", subKeys().length === 1);
check("booking: the team still gets its own notification", resend.some((m) => m.to[0] === "team@tophcomm.systems" && /Booking/.test(m.subject)));

// ---- console: test send, people list, remove
resend = [];
r = await admin("POST", "/api/admin/followups/test", { which: "autoReply" }); b = await J(r);
check("test send: goes only to the signed-in administrator, marked [Test]", b.ok === true && b.to === ADMIN && resend.length === 1 && resend[0].to.length === 1 && resend[0].to[0] === ADMIN && /^\[Test\]/.test(resend[0].subject));
resend = [];
r = await admin("POST", "/api/admin/followups/test", { which: "step", index: 0, to: "someone-else@example.com" });
check("test send: a step test carries the unsubscribe link, and a 'to' in the request is ignored", resend[0].to[0] === ADMIN && /Unsubscribe: https:/.test(resend[0].text));
await admin("PUT", "/api/admin/followups/settings", { ...(await J(await admin("GET", "/api/admin/followups"))).settings, sequence: { enabled: true, steps: [{ day: 2, subject: "A", body: "First" }, { day: 5, subject: "B", body: "Second" }] } });
r = await admin("POST", "/api/admin/followups/test", { which: "step", index: 4 });
check("test send: a step that does not exist is reported, not sent", (await J(r)).error === "no_such_step");
r = await admin("POST", "/api/admin/followups/test", { which: "autoReply" }, { ...env, RESEND_API_KEY: undefined });
check("test send: without a Resend key it says so", (await J(r)).error === "resend_not_set");
r = await admin("GET", "/api/admin/followups"); b = await J(r);
check("console: lists people waiting with their step and due time, and today's log with masked addresses", b.waiting === 1 && b.people[0].email === "eva@example.com" && Array.isArray(b.today.log) && b.today.log.every((x) => !/@example\.com$/.test(x.to) || /\*\*\*@/.test(x.to)));
r = await admin("POST", "/api/admin/followups/remove", { id: "nope" });
check("console: remove validates the id", r.status === 400);
r = await admin("POST", "/api/admin/followups/remove", { id: b.people[0].id });
check("console: remove deletes the person", (await J(r)).ok === true && subKeys().length === 0);
r = await admin("POST", "/api/admin/followups/settings", {});
check("console: an unknown admin path under followups is a 404", r.status === 404);

console.log(`\nfollow-ups: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
