// Mail routes: Cloudflare Email Routing binding first, Resend as fallback, short non-sensitive failure codes.
import worker from "../.test-build/worker.mjs";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? "  | " + detail : "")); ok ? pass++ : fail++; };

const kv = new Map();
const sent = []; let resendCalls = 0, bindingError = null, resendOk = true;
globalThis.fetch = async (url, init) => {
  if (String(url).includes("turnstile")) return new Response(JSON.stringify({ success: true }));
  if (String(url).includes("resend")) { resendCalls++; return new Response("{}", { status: resendOk ? 200 : 403 }); }
  throw new Error("unexpected fetch " + url);
};
const MAIL = { send: async (m) => { if (bindingError) throw new Error(bindingError); sent.push(m); } };
const base = {
  ALLOWED_ORIGINS: "https://tophcomm.systems", MAIL_FROM: "forms@tophcomm.systems", MAIL_TO: "sales@tophcomm.systems",
  NOTIFY_TO: "owner@example.com", MIN_FILL_MS: "3000", RATE_LIMIT_PER_HOUR: "100", TURNSTILE_SECRET: "s", IP_HASH_SALT: "salt",
  FORMS_KV: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, list: async () => ({ keys: [] }), delete: async () => {} },
};
let n = 0;
const submit = (env, over = {}) => worker.fetch(new Request("https://forms.tophcomm.systems/submit", {
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: "https://tophcomm.systems", "CF-Connecting-IP": `10.0.0.${++n}` },
  body: JSON.stringify({ kind: "contact", turnstileToken: "t", startedAt: Date.now() - 10000, website: "", data: { name: "Ana Reyes", email: "ana@example.com", company: "", topic: "Services", message: "Hello \u00e9\u00e8 we need help with a rollout.", consent: true, ...over } }),
}), env);
const decode = (raw) => {
  const [head, ...rest] = raw.split("\r\n\r\n"); const body = Buffer.from(rest.join("\r\n\r\n").replace(/\s+/g, ""), "base64").toString("utf8");
  return { head, body };
};

// 1. Email Routing binding only (no Resend key at all)
{
  const env = { ...base, MAIL };
  const r = await submit(env); const j = await r.json();
  check("binding only: the form succeeds with no Resend key", r.status === 200 && j.ok === true, JSON.stringify(j));
  const m = sent[0]; const { head, body } = decode(m.raw);
  check("binding: sent from the form address to the verified inbox", m.from === "forms@tophcomm.systems" && m.to === "owner@example.com");
  check("binding: Reply-To is the visitor so replying reaches them", /\r\nReply-To: ana@example\.com\r\n/.test("\r\n" + head + "\r\n"));
  check("binding: required headers are present", /MIME-Version: 1\.0/.test(head) && /Message-ID: <[0-9a-f-]+@tophcomm\.systems>/.test(head) && /Date: /.test(head) && /Content-Transfer-Encoding: base64/.test(head));
  check("binding: the body keeps accents and carries the message", body.includes("\u00e9\u00e8") && body.includes("we need help with a rollout") && body.includes("name: Ana Reyes"));
  check("binding: no Resend call was made", resendCalls === 0);
  const h = await (await worker.fetch(new Request("https://forms.tophcomm.systems/health"), env)).json();
  check("health reports mail on with only the binding", h.mail === true && !JSON.stringify(h).includes("owner@example.com"));
}
// 2. Header injection through user-controlled fields
{
  sent.length = 0;
  const env = { ...base, MAIL };
  const r = await submit(env, { name: "Evil\r\nBcc: attacker@example.com" });
  const raw = sent[0]?.raw ?? "";
  const headerBlock = raw.split("\r\n\r\n")[0];
  check("injection: line breaks in the name cannot add a header", r.status === 200 && !/^Bcc:/mi.test(headerBlock));
}
// 3. Binding refuses (inbox not verified) -> short code, no data
{
  bindingError = "destination address is not a verified address";
  const r = await submit({ ...base, MAIL }); const j = await r.json();
  check("unverified inbox returns mail_unverified_inbox and no submitted data", r.status === 502 && j.error === "mail_unverified_inbox" && !JSON.stringify(j).includes("Ana"), JSON.stringify(j));
  // 4. Fallback to Resend when the binding fails and a key exists
  resendCalls = 0;
  const r2 = await submit({ ...base, MAIL, RESEND_API_KEY: "re_x" });
  check("binding failure falls back to Resend when a key is set", r2.status === 200 && resendCalls === 1);
  bindingError = null;
}
// 5. Nothing configured
{
  const r = await submit({ ...base }); const j = await r.json();
  check("no mail route configured returns mail_not_set_up", r.status === 502 && j.error === "mail_not_set_up", JSON.stringify(j));
  const h = await (await worker.fetch(new Request("https://forms.tophcomm.systems/health"), { ...base })).json();
  check("health reports mail off when nothing is configured", h.mail === false);
}
// 6. Resend only still works (existing deployments)
{
  resendCalls = 0; resendOk = true;
  const r = await submit({ ...base, RESEND_API_KEY: "re_x" });
  check("Resend-only setups keep working", r.status === 200 && resendCalls === 1);
  resendOk = false;
  const r2 = await submit({ ...base, RESEND_API_KEY: "re_x" }); const j2 = await r2.json();
  check("Resend failure keeps its status code", r2.status === 502 && j2.error === "mail_403", JSON.stringify(j2));
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
