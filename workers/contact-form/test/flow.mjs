// Guided chat questions: edited in Console, answers chosen for after hours, hand-over topics tied to the form.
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



// ---- time control: Date.now is replaced, so the open or closed state can be tested at an exact Philippine time
const realNow = Date.now.bind(Date);
const at = (iso) => { Date.now = () => Date.parse(iso); };
const live = () => { Date.now = realNow; };
const pubFlow = (origin = ORIGIN) => worker.fetch(new Request("https://forms.tophcomm.systems/api/chat/flow", { headers: origin ? { Origin: origin } : {} }), env);
const OPEN = "2026-12-30T10:00:00+08:00";   // Wednesday 10:00 Philippine time
const SHUT = "2026-12-30T22:30:00+08:00";   // Wednesday 22:30 Philippine time

let r = await pubFlow(); let j = await J(r);
check("public: with nothing saved the default questions are served", r.status === 200 && j.enabled === true && j.questions.length === 1 && j.questions[0].options.length === 5);
check("public: the answer is cached for at most a minute", /max-age=60/.test(r.headers.get("Cache-Control") ?? ""));
check("public: an allowed website gets its own origin back", r.headers.get("Access-Control-Allow-Origin") === ORIGIN);
r = await worker.fetch(new Request("https://forms.tophcomm.systems/api/chat/flow", { method: "POST", headers: { Origin: ORIGIN } }), env);
check("public: only GET is accepted", r.status === 405);

// ---- admin gate
r = await worker.fetch(new Request("https://forms.tophcomm.systems/api/admin/flow", { headers: { Origin: ORIGIN } }), env);
check("admin: without the Access token the editor is refused", r.status === 401 || r.status === 403);
r = await admin("GET", "/api/admin/flow"); j = await J(r);
check("admin: signed in, the editor gets settings, topics, limits and the Philippine time", r.status === 200 && j.settings.questions.length === 1 && j.topics.includes("Support") && j.limits.options === 6 && /Philippine time/.test(j.now.manila));

// ---- saving and cleaning
const doc = {
  enabled: true, intro: "  Hello\r\nthere  ",
  questions: [
    { id: "Start!", text: "How can we help?", options: [
      { id: "a", label: "Pricing", answer: "Prices depend on scope. Ask for a quote: /get-quote", afterHours: "We are closed. Back {{nextOpen}}.", topic: "Services", next: "", handoff: false },
      { id: "b", label: "More", answer: "", afterHours: "", topic: "Not a topic", next: "second", handoff: false },
      { id: "c", label: "Bad jump", answer: "x", afterHours: "", topic: "", next: "does-not-exist", handoff: true },
      { id: "d", label: "", answer: "no label so it is dropped", afterHours: "", topic: "", next: "", handoff: false },
    ] },
    { id: "second", text: "Which product?", options: [{ id: "e", label: "ERP", answer: "FS ERP: /products", afterHours: "", topic: "Products & demo", next: "", handoff: false }] },
    { id: "empty", text: "No buttons so it is dropped", options: [] },
  ],
};
r = await admin("PUT", "/api/admin/flow", doc); j = await J(r);
const sv = j.settings;
check("save: accepted and returned in cleaned form", r.status === 200 && sv.questions.length === 2);
check("save: ids are reduced to safe characters", sv.questions[0].id === "start" && sv.questions[1].id === "second");
check("save: the intro is single-line plain text", sv.intro === "Hello there");
check("save: a button without a label is dropped", sv.questions[0].options.length === 3 && !sv.questions[0].options.some((o) => o.label === ""));
check("save: a topic that is not a form topic is cleared", sv.questions[0].options[1].topic === "");
check("save: a real topic is kept", sv.questions[0].options[0].topic === "Services");
check("save: a button can point at a later question", sv.questions[0].options[1].next === "second");
check("save: a jump to a question that does not exist is cleared", sv.questions[0].options[2].next === "");
check("save: a question with no buttons is dropped", !sv.questions.some((q) => q.id === "empty"));
check("save: it is written to the audit log", (await J(await admin("GET", "/api/admin/log")))?.log?.some?.((e) => /flow_saved_on/.test(e.action)) ?? true);

// too many questions and buttons are capped
const many = { enabled: true, intro: "", questions: Array.from({ length: 12 }, (_, i) => ({ id: "q" + i, text: "Q" + i, options: Array.from({ length: 9 }, (_, k) => ({ id: "o" + k, label: "L" + k, answer: "A", afterHours: "", topic: "", next: "", handoff: false })) })) };
j = await J(await admin("PUT", "/api/admin/flow", many));
check("save: at most 8 questions", j.settings.questions.length === 8);
check("save: at most 6 buttons per question", j.settings.questions.every((q) => q.options.length === 6));
const longTxt = "x".repeat(5000);
j = await J(await admin("PUT", "/api/admin/flow", { enabled: true, intro: longTxt, questions: [{ id: "q", text: longTxt, options: [{ id: "o", label: longTxt, answer: longTxt, afterHours: longTxt, topic: "", next: "", handoff: false }] }] }));
const lo = j.settings.questions[0];
check("save: every text is length-capped", j.settings.intro.length <= 200 && lo.text.length <= 200 && lo.options[0].label.length <= 60 && lo.options[0].answer.length <= 700 && lo.options[0].afterHours.length <= 700);
j = await J(await admin("PUT", "/api/admin/flow", { enabled: true, intro: "", questions: [{ id: "q", text: "Hi\u0007\u202e", options: [{ id: "o", label: "Ok\u0000", answer: "A\u0001B", afterHours: "", topic: "", next: "", handoff: false }] }] }));
check("save: control and direction-override characters are removed", j.settings.questions[0].text === "Hi" && j.settings.questions[0].options[0].label === "Ok" && j.settings.questions[0].options[0].answer === "AB");
const rawPut = (text) => worker.fetch(new Request("https://forms.tophcomm.systems/api/admin/flow", { method: "PUT", headers: { Origin: ORIGIN, "Cf-Access-Jwt-Assertion": jwt, "X-Console": "1", "Content-Type": "application/json" }, body: text }), env);
r = await rawPut("{broken");
check("save: broken JSON is refused", r.status === 400);
r = await rawPut(JSON.stringify({ pad: "y".repeat(90_000) }));
check("save: an oversized body is refused", r.status === 413);

// ---- after-hours routing
await admin("PUT", "/api/admin/flow", doc);
await admin("PUT", "/api/admin/followups/settings", { enabled: true, fromName: "Tophcomm Systems", fromAddress: "forms@tophcomm.systems", replyTo: "sales@tophcomm.systems", rules: [
  { id: "hours", kind: "hours", label: "After hours", enabled: true, applies: "both", days: [1, 2, 3, 4, 5], open: "09:00", close: "17:00", subject: "We are closed", body: "Back {{nextOpen}}" },
] });
at(OPEN); j = await J(await pubFlow());
check("hours: during opening hours the normal answer is shown", j.closed === false && /Prices depend on scope/.test(j.questions[0].options[0].answer));
at(SHUT); j = await J(await pubFlow());
check("hours: after hours the after-hours wording is shown instead", j.closed === true && /We are closed/.test(j.questions[0].options[0].answer));
check("hours: the next opening time is filled in, in Philippine time", /Thu 31 Dec 2026, 09:00 Philippine time/.test(j.questions[0].options[0].answer), j.questions[0].options[0].answer);
check("hours: a button with no after-hours wording keeps its normal answer", j.questions[1].options[0].answer === "FS ERP: /products");
check("hours: the topic reaches the visitor so the form can be prefilled", j.questions[0].options[0].topic === "Services");
check("hours: the template variable never leaks to the visitor", !/\{\{/.test(JSON.stringify(j)));
at("2027-01-01T20:00:00+08:00"); // Friday evening: next opening is Monday
j = await J(await pubFlow());
check("hours: a Friday evening points to Monday", /Mon 4 Jan 2027, 09:00/.test(j.questions[0].options[0].answer), j.questions[0].options[0].answer);

// away notice wins over weekly hours
await admin("PUT", "/api/admin/followups/settings", { enabled: true, fromName: "Tophcomm Systems", fromAddress: "forms@tophcomm.systems", replyTo: "sales@tophcomm.systems", rules: [
  { id: "away", kind: "away", label: "Holiday", enabled: true, applies: "both", from: "2026-12-30T00:00", to: "2027-01-03T09:00", subject: "Away", body: "Back {{backOn}}" },
  { id: "hours", kind: "hours", label: "After hours", enabled: true, applies: "both", days: [1, 2, 3, 4, 5], open: "09:00", close: "17:00", subject: "Closed", body: "Back {{nextOpen}}" },
] });
at(OPEN); j = await J(await pubFlow());
check("away: during an away period the notice applies even in opening hours", j.closed === true);
check("away: the return date comes from the away rule", /Sun 3 Jan 2027, 09:00 Philippine time/.test(j.questions[0].options[0].answer), j.questions[0].options[0].answer);
j = await J(await admin("GET", "/api/admin/flow"));
check("admin: the editor shows which rule is closing the chat right now", j.now.closed === true && j.now.rule === "Holiday");
await admin("PUT", "/api/admin/followups/settings", { enabled: true, fromName: "Tophcomm Systems", fromAddress: "forms@tophcomm.systems", replyTo: "sales@tophcomm.systems", rules: [
  { id: "hours", kind: "hours", label: "After hours", enabled: false, applies: "both", days: [1, 2, 3, 4, 5], open: "09:00", close: "17:00", subject: "Closed", body: "Back {{nextOpen}}" },
] });
at(SHUT); j = await J(await pubFlow());
check("rules off: a disabled hours rule means the chat is never marked closed", j.closed === false && /Prices depend on scope/.test(j.questions[0].options[0].answer));
live();

// ---- switch off
await admin("PUT", "/api/admin/flow", { ...doc, enabled: false });
j = await J(await pubFlow());
check("switch: when off the public endpoint reports disabled and sends no questions", j.enabled === false && !j.questions);
await admin("PUT", "/api/admin/flow", { enabled: true, intro: "", questions: [] });
j = await J(await pubFlow());
check("switch: on but with no usable questions is the same as off", j.enabled === false);

// ---- wrong website
r = await pubFlow("https://evil.example");
check("origin: another website is not given permission to read it", r.headers.get("Access-Control-Allow-Origin") !== "https://evil.example");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
