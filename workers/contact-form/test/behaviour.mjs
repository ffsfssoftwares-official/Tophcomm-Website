import worker from "../.test-build/worker.mjs";

const kv = new Map();
const env = {
  ALLOWED_ORIGINS: "https://tophcomm.systems,https://www.tophcomm.systems",
  MAIL_FROM: "forms@tophcomm.systems", MAIL_TO: "hello@tophcomm.systems",
  MIN_FILL_MS: "3000", RATE_LIMIT_PER_HOUR: "5",
  TURNSTILE_SECRET: "s", RESEND_API_KEY: "r", IP_HASH_SALT: "salt",
  FORMS_KV: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } },
};
let turnstileOk = true, mailOk = true, mails = [];
globalThis.fetch = async (url, init) => {
  if (String(url).includes("turnstile")) return new Response(JSON.stringify({ success: turnstileOk }));
  if (String(url).includes("resend")) { mails.push(JSON.parse(init.body)); return new Response("{}", { status: mailOk ? 200 : 500 }); }
  throw new Error("unexpected fetch " + url);
};

const ORIGIN = "https://tophcomm.systems";
const good = {
  contact: { name: "Ana Reyes", email: "ana@example.com", company: "", topic: "Services", message: "We need help with a rollout.", consent: true },
};
const post = (body, { origin = ORIGIN, ip = "1.1.1.1", ct = "application/json", raw } = {}) =>
  worker.fetch(new Request("https://forms.tophcomm.systems/submit", {
    method: "POST",
    headers: { "Content-Type": ct, ...(origin ? { Origin: origin } : {}), "CF-Connecting-IP": ip },
    body: raw ?? JSON.stringify(body),
  }), env);
const env1 = (over = {}) => ({ kind: "contact", data: good.contact, turnstileToken: "tok", startedAt: Date.now() - 10000, website: "", ...over });

let pass = 0, fail = 0;
const t = async (name, fn, expect) => {
  const r = await fn(); const ok = r.status === expect;
  console.log((ok ? "PASS" : "FAIL") + "  " + String(r.status).padEnd(4) + name + (ok ? "" : `  (expected ${expect})`));
  ok ? pass++ : fail++; return r;
};

await t("valid contact submission -> 200", () => post(env1()), 200);
console.log("      mail sent:", mails.length === 1, "| reply_to:", mails[0]?.reply_to, "| subject:", mails[0]?.subject);
await t("disallowed origin -> 403", () => post(env1(), { origin: "https://evil.example" }), 403);
await t("missing Origin -> 403", () => post(env1(), { origin: null }), 403);
await t("wrong content-type -> 415", () => post(env1(), { ct: "text/plain" }), 415);
await t("oversize body (>10KB) -> 413", () => post(null, { raw: JSON.stringify(env1({ data: { ...good.contact, message: "x".repeat(11000) } })) }), 413);
await t("malformed JSON -> 400", () => post(null, { raw: "{not json" }), 400);
const before = mails.length;
await t("honeypot filled -> fake 200, NO mail", () => post(env1({ website: "http://spam" })), 200);
console.log("      honeypot sent no mail:", mails.length === before);
await t("time-trap (submitted <3s) -> 400", () => post(env1({ startedAt: Date.now() - 500 })), 400);
turnstileOk = false;
await t("Turnstile fails -> 403", () => post(env1(), { ip: "2.2.2.2" }), 403);
turnstileOk = true;
await t("invalid email -> 422", () => post(env1({ data: { ...good.contact, email: "nope" } }), { ip: "3.3.3.3" }), 422);
await t("consent false -> 422", () => post(env1({ data: { ...good.contact, consent: false } }), { ip: "3.3.3.3" }), 422);
await t("unknown extra field (strict) -> 422", () => post(env1({ data: { ...good.contact, admin: true } }), { ip: "3.3.3.3" }), 422);
await t("control chars in name -> 422", () => post(env1({ data: { ...good.contact, name: "A\u0000na" } }), { ip: "3.3.3.3" }), 422);
await t("valid quote -> 200", () => post({ kind: "quote", turnstileToken: "t", startedAt: Date.now() - 9000, website: "", data: {
  interests: ["Enterprise Software Development"], description: "Need an ERP rollout across three sites.", timeline: "1 to 3 months",
  location: "Cebu", budget: "PHP 2M to 10M", name: "Ben Cruz", email: "ben@example.com", company: "Acme", phone: "+63 900 000 0000", consent: true } }, { ip: "4.4.4.4" }), 200);
await t("valid newsletter -> 200", () => post({ kind: "newsletter", turnstileToken: "t", startedAt: Date.now() - 9000, website: "", data: { email: "c@example.com" } }, { ip: "5.5.5.5" }), 200);
console.log("      newsletter stored in KV:", kv.has("nl:c@example.com"));
mailOk = false;
await t("mail provider failure -> 502", () => post(env1(), { ip: "6.6.6.6" }), 502);
{
  const r = await post(env1(), { ip: "6.6.6.7" }); const b = await r.json();
  const ok = b.error === "mail_500" && !JSON.stringify(b).includes("Ana") && !JSON.stringify(b).includes("example.com");
  console.log((ok ? "PASS" : "FAIL") + "  mail failure returns a short code and no submitted data | " + JSON.stringify(b)); ok ? pass++ : fail++;
  const bad = await (await post(env1({ turnstileToken: "x" }), { ip: "6.6.6.8" })).json().catch(() => ({}));
}
turnstileOk = false;
{
  const b = await (await post(env1(), { ip: "6.6.6.9" })).json();
  console.log((b.error === "spam_check" ? "PASS" : "FAIL") + "  failed Turnstile returns code spam_check | " + JSON.stringify(b)); b.error === "spam_check" ? pass++ : fail++;
}
turnstileOk = true;
{
  const b = await (await post(env1(), { ip: "6.6.7.1", origin: "https://evil.example" })).json();
  console.log((b.error === "origin" ? "PASS" : "FAIL") + "  wrong origin returns code origin | " + JSON.stringify(b)); b.error === "origin" ? pass++ : fail++;
}
mailOk = true;
for (let i = 0; i < 5; i++) await post(env1(), { ip: "9.9.9.9" });
await t("6th request from same IP in the hour -> 429", () => post(env1(), { ip: "9.9.9.9" }), 429);
const pre = await worker.fetch(new Request("https://forms.tophcomm.systems/submit", { method: "OPTIONS", headers: { Origin: ORIGIN } }), env);
console.log((pre.status === 204 ? "PASS" : "FAIL") + "  204 CORS preflight | allow-origin:", pre.headers.get("Access-Control-Allow-Origin")); pre.status === 204 ? pass++ : fail++;
const g = await worker.fetch(new Request("https://forms.tophcomm.systems/other"), env);
console.log((g.status === 404 ? "PASS" : "FAIL") + "  404 unknown path"); g.status === 404 ? pass++ : fail++;
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
