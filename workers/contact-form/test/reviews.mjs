// Console API: Access JWT verification (fail closed), CSRF rules, draft/publish/rollback, image upload checks, public reads.
import worker from "../.test-build/worker.mjs";
import { webcrypto } from "node:crypto";

const ORIGIN = "https://tophcomm.systems";
const TEAM = "tophcomm.cloudflareaccess.com";
const AUD = "aud-tag-123";
const store = new Map(), meta = new Map();
const kv = {
  get: async (k) => { const v = store.get(k); return v === undefined ? null : typeof v === "string" ? v : null; },
  getWithMetadata: async (k) => ({ value: store.get(k) ?? null, metadata: meta.get(k) ?? null }),
  put: async (k, v, o) => { store.set(k, v); if (o?.metadata) meta.set(k, o.metadata); },
  delete: async (k) => { store.delete(k); meta.delete(k); },
  list: async ({ prefix }) => ({ keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name, metadata: meta.get(name) })) }),
};
const baseEnv = { ALLOWED_ORIGINS: `${ORIGIN},https://www.tophcomm.systems`, MAIL_FROM: "f@x.co", MAIL_TO: "a@x.co", MIN_FILL_MS: "3000", RATE_LIMIT_PER_HOUR: "5", TURNSTILE_SECRET: "s", RESEND_API_KEY: "r", IP_HASH_SALT: "x", FORMS_KV: kv };
const env = { ...baseEnv, ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_EMAILS: "Fritz@Tophcomm.systems, other@x.co" };

const subtle = webcrypto.subtle;
const kp = await subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const other = await subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const jwk = { ...(await subtle.exportKey("jwk", kp.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
async function token(over = {}, key = kp.privateKey, header = {}) {
  const now = Math.floor(Date.now() / 1000);
  const payload = { iss: `https://${TEAM}`, aud: [AUD], email: "fritz@tophcomm.systems", exp: now + 600, iat: now, ...over };
  const h = { alg: "RS256", kid: "k1", typ: "JWT", ...header };
  const data = `${b64(h)}.${b64(payload)}`;
  const sig = Buffer.from(await subtle.sign("RSASSA-PKCS1-v1_5", key, Buffer.from(data))).toString("base64url");
  return `${data}.${sig}`;
}
let certFetches = 0;
let turnstileOk = true;
const mails = [];
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u === `https://${TEAM}/cdn-cgi/access/certs`) { certFetches++; return new Response(JSON.stringify({ keys: [jwk] })); }
  if (u.startsWith("https://challenges.cloudflare.com/")) return new Response(JSON.stringify({ success: turnstileOk }));
  if (u === "https://api.resend.com/emails") { mails.push(JSON.parse(init.body)); return new Response("{}", { status: 200 }); }
  throw new Error("unexpected fetch " + u);
};

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log((ok ? "PASS  " : "FAIL  ") + n + (d ? "  | " + d : "")); ok ? pass++ : fail++; };
const call = async (method, path, { jwt, origin = ORIGIN, console: c = true, body, headers = {}, e = env } = {}) => {
  const h = { ...(origin ? { Origin: origin } : {}), ...(jwt ? { "Cf-Access-Jwt-Assertion": jwt } : {}), ...(c && method !== "GET" && path.startsWith("/api/admin") ? { "X-Console": "1" } : {}), ...headers };
  return worker.fetch(new Request("https://forms.tophcomm.systems" + path, { method, headers: h, body }), e);
};
const J = async (r) => { try { return await r.json(); } catch { return null; } };
const jwt = await token();
const admin = (method, path, body) => call(method, path, { jwt, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
const submit = (over = {}, o = {}) => call("POST", "/api/reviews/submit", {
  headers: { "Content-Type": "application/json", "CF-Connecting-IP": o.ip ?? "203.0.113.7" }, origin: o.origin === undefined ? ORIGIN : o.origin,
  body: JSON.stringify({ token: "", name: "Alex Reyes", role: "Operations Manager", company: "Example Co", rating: 5, text: "The team mapped our approval process and automated it in two weeks.", consent: true, turnstileToken: "t", startedAt: Date.now() - 20000, ...over }),
});

// ---- empty state and guards on the admin side
let r = await call("GET", "/api/reviews");
let b = await J(r);
check("public reviews: empty at first, both switches default on, nothing seeded", r.status === 200 && b.ok && b.count === 0 && b.average === 0 && b.reviews.length === 0 && b.pageEnabled === true && b.tabEnabled === true);
r = await call("GET", "/api/admin/reviews");
check("admin reviews list needs Access (no JWT -> 401)", r.status === 401);
r = await call("POST", "/api/admin/reviews/invite", { jwt, console: false, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ labels: ["A"] }) });
check("creating an invite without the console header -> 403", r.status === 403);
r = await admin("POST", "/api/admin/reviews/invite", { labels: [] });
check("an invite request with no names is refused", r.status === 400);

// ---- invites
r = await admin("POST", "/api/admin/reviews/invite", { kind: "company", labels: ["Acme Builders", "  Blue Harbor Telecom ", "<b>Bold</b> Co"] });
b = await J(r);
const tokens = b.invites.map((i) => i.token);
check("three invite links are created, each a 32-hex single-use token with a 60-day expiry", r.status === 200 && tokens.length === 3 && tokens.every((t) => /^[a-f0-9]{32}$/.test(t)) && b.invites.every((i) => Date.parse(i.expiresAt) > Date.now() + 59 * 864e5));
r = await admin("POST", "/api/admin/reviews/invite", { kind: "individual", labels: Array.from({ length: 30 }, (_, i) => `Person ${i}`) });
b = await J(r);
check("at most 20 invites are made in one request", r.status === 200 && b.invites.length === 20);
const personToken = b.invites[0].token;
r = await call("GET", `/api/reviews/invite?t=${tokens[0]}`);
b = await J(r);
check("a valid invite says who it is for", r.status === 200 && b.ok && b.label === "Acme Builders" && b.kind === "company");
for (const bad of ["", "zzz", "A".repeat(32), "0".repeat(32)]) {
  r = await call("GET", `/api/reviews/invite?t=${bad}`);
  check(`invite lookup with ${bad ? "a bad or unknown" : "no"} token -> 404`, r.status === 404);
}

// ---- submit guards
r = await submit({ token: tokens[0] }, { origin: null });
check("submit with no Origin -> 403", r.status === 403);
r = await submit({ token: tokens[0] }, { origin: "https://evil.example" });
check("submit from a foreign Origin -> 403", r.status === 403);
r = await call("POST", "/api/reviews/submit", { headers: { "Content-Type": "text/plain" }, body: "{}" });
check("submit with the wrong content type -> 415", r.status === 415);
for (const [name, over] of [["a bad token", { token: "nope" }], ["rating 6", { token: tokens[0], rating: 6 }], ["rating 0", { token: tokens[0], rating: 0 }], ["a fractional rating", { token: tokens[0], rating: 4.5 }], ["no consent", { token: tokens[0], consent: false }], ["text too short", { token: tokens[0], text: "Great." }], ["an extra field", { token: tokens[0], admin: true }], ["a control character in the name", { token: tokens[0], name: "Al\u0000ex" }]]) {
  r = await submit(over);
  check(`submit with ${name} -> 422`, r.status === 422);
}
r = await submit({ token: tokens[0], startedAt: Date.now() - 2000 });
check("submit faster than a person can write (under 8 s) -> 400", r.status === 400);
r = await submit({ token: tokens[0], website: "http://spam.example" });
check("honeypot: bots are told it worked, and nothing is stored", r.status === 200 && (await J(await admin("GET", "/api/admin/reviews"))).items.length === 0);
turnstileOk = false;
r = await submit({ token: tokens[0] });
check("a failed Turnstile check -> 403 and the invite stays usable", r.status === 403 && (await call("GET", `/api/reviews/invite?t=${tokens[0]}`)).status === 200);
turnstileOk = true;
r = await submit({ token: "f".repeat(32) });
check("an unknown invite -> 410", r.status === 410);

// ---- a good review: pending, hidden, then approved
r = await submit({ token: tokens[0], text: "They mapped our approvals and automated them <script>alert(1)</script> in two weeks." });
check("a valid review is accepted", r.status === 200);
check("the administrator is emailed that a review waits, without the review text", mails.length === 1 && /waiting for your approval/.test(mails[0].subject) && /Acme Builders/.test(mails[0].text) && !/script|approvals/.test(JSON.stringify(mails[0])));
check("the invite is single-use: the link now says invalid", (await call("GET", `/api/reviews/invite?t=${tokens[0]}`)).status === 404);
r = await submit({ token: tokens[0] });
check("sending again with the same invite -> 410", r.status === 410);
b = await J(await call("GET", "/api/reviews"));
check("a pending review is not public", b.count === 0 && b.reviews.length === 0);
b = await J(await admin("GET", "/api/admin/reviews"));
const item = b.items[0];
check("the console sees it as pending, with who it was invited for", b.items.length === 1 && item.status === "pending" && item.label === "Acme Builders" && b.stats.pending === 1 && b.stats.invitesOpen >= 22);
check("no email address, IP address or token is stored on the review", !/token|ip|email|@/i.test(Object.keys(item).join(" ")) && !JSON.stringify(item).includes("203.0.113.7"));

r = await admin("POST", "/api/admin/reviews/decide", { id: "nope", action: "approve" });
check("deciding on a bad id -> 400", r.status === 400);
r = await admin("POST", "/api/admin/reviews/decide", { id: item.id, action: "publish-everything" });
check("deciding with an unknown action -> 400", r.status === 400);
r = await admin("POST", "/api/admin/reviews/decide", { id: item.id, action: "approve", sourceLabel: "LinkedIn", sourceUrl: "javascript:alert(1)" });
check("approving with a javascript: link keeps the review but drops the link", r.status === 200 && (await J(await admin("GET", "/api/admin/reviews"))).items[0].sourceUrl === "");
r = await admin("POST", "/api/admin/reviews/decide", { id: item.id, action: "approve", sourceLabel: "LinkedIn", sourceUrl: "http://linkedin.com/x" });
check("approving with an http:// link drops the link (https only)", (await J(await admin("GET", "/api/admin/reviews"))).items[0].sourceUrl === "");
r = await admin("POST", "/api/admin/reviews/decide", { id: item.id, action: "approve", sourceLabel: "Posted on LinkedIn", sourceUrl: "https://www.linkedin.com/company/example/" });
check("approving with an https link keeps it", r.status === 200);
b = await J(await call("GET", "/api/reviews"));
const pub = b.reviews[0];
check("an approved review is public at once, with the exact words the client wrote", b.count === 1 && b.average === 5 && b.distribution[4] === 1 && pub.text.includes("<script>alert(1)</script>") && pub.name === "Alex Reyes");
check("the public view leaks no invite label, token, status or decider", !("label" in pub) && !("token" in pub) && !("status" in pub) && !("decidedBy" in pub) && pub.sourceUrl === "https://www.linkedin.com/company/example/" && pub.sourceLabel === "Posted on LinkedIn");
check("the review text cannot be edited from the console (no such endpoint)", (await admin("PUT", `/api/admin/reviews/${item.id}`, { text: "changed" })).status === 404);

// ---- the rating mix
await submit({ token: tokens[1], name: "Dana Cruz", rating: 4, text: "Clear communication and a tidy handover document at the end." }, { ip: "203.0.113.8" });
await submit({ token: personToken, name: "Sam Lim", rating: 3, text: "Good result overall, though access to our systems took a while to arrange." }, { ip: "203.0.113.9" });
b = await J(await admin("GET", "/api/admin/reviews"));
for (const i of b.items.filter((x) => x.status === "pending")) await admin("POST", "/api/admin/reviews/decide", { id: i.id, action: i.rating === 3 ? "reject" : "approve" });
b = await J(await call("GET", "/api/reviews"));
check("the average and the 1-to-5 distribution count only approved reviews (5 and 4 -> 4.5)", b.count === 2 && b.average === 4.5 && b.distribution.join() === "0,0,0,1,1");
r = await admin("POST", "/api/admin/reviews/decide", { id: (await J(await admin("GET", "/api/admin/reviews"))).items.find((i) => i.rating === 4).id, action: "unapprove" });
b = await J(await call("GET", "/api/reviews"));
check("un-approving takes a review off the public page at once", b.count === 1 && b.average === 5);

// ---- rate limit
let limited = 0;
for (let n = 0; n < 7; n++) { const x = await submit({ token: "e".repeat(32) }, { ip: "198.51.100.5" }); if (x.status === 429) limited++; }
check("one visitor is limited to 5 review submissions an hour (the 6th and later get 429)", limited >= 2);

// ---- switches and platform links
r = await admin("PUT", "/api/admin/reviews/settings", { pageEnabled: true, tabEnabled: false, links: [{ label: "LinkedIn", url: "https://www.linkedin.com/company/tophcommsystems" }, { label: "Bad", url: "javascript:alert(1)" }, { label: "Plain http", url: "http://example.com" }, { label: "", url: "https://example.com" }, { label: "Job board", url: "https://ph.jobstreet.com/companies/example" }] });
b = await J(r);
check("platform links keep only real https addresses with a label", r.status === 200 && b.settings.links.length === 2 && b.settings.tabEnabled === false && b.settings.pageEnabled === true);
b = await J(await call("GET", "/api/reviews"));
check("the tab switch is reported publicly, and the links are served", b.tabEnabled === false && b.pageEnabled === true && b.links.length === 2);
await admin("PUT", "/api/admin/reviews/settings", { pageEnabled: false, tabEnabled: false, links: [] });
b = await J(await call("GET", "/api/reviews"));
check("with both switches off the public endpoint returns no reviews and no count", b.pageEnabled === false && b.reviews.length === 0 && b.count === 0);
await admin("PUT", "/api/admin/reviews/settings", { pageEnabled: true, tabEnabled: true, links: [] });

// ---- revoke and delete
b = await J(await admin("GET", "/api/admin/reviews"));
const open = b.invites.find((i) => !i.used);
r = await admin("POST", "/api/admin/reviews/invite/revoke", { token: open.token });
check("a revoked invite stops working", r.status === 200 && (await call("GET", `/api/reviews/invite?t=${open.token}`)).status === 404);
const toDelete = b.items.find((i) => i.status === "approved");
r = await admin("POST", "/api/admin/reviews/decide", { id: toDelete.id, action: "delete" });
b = await J(await call("GET", "/api/reviews"));
check("deleting a review removes it for good", r.status === 200 && b.count === 0);
b = await J(await admin("GET", "/api/admin/state"));
check("review actions are written to the activity log", b.activity.some((a) => a.action === "review_approve") && b.activity.some((a) => a.action === "review_invites_created") && b.activity.some((a) => a.action === "review_settings"));
check("CORS preflight on submit answers for the site and refuses others", (await call("OPTIONS", "/api/reviews/submit")).status === 204 && (await call("OPTIONS", "/api/reviews/submit", { origin: "https://evil.example" })).status === 403);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
