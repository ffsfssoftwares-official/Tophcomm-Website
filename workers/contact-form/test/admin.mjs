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
globalThis.fetch = async (url) => {
  if (String(url) === `https://${TEAM}/cdn-cgi/access/certs`) { certFetches++; return new Response(JSON.stringify({ keys: [jwk] })); }
  throw new Error("unexpected fetch " + url);
};

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log((ok ? "PASS  " : "FAIL  ") + n + (d ? "  | " + d : "")); ok ? pass++ : fail++; };
const call = async (method, path, { jwt, origin = ORIGIN, console: c = true, body, headers = {}, e = env } = {}) => {
  const h = { ...(origin ? { Origin: origin } : {}), ...(jwt ? { "Cf-Access-Jwt-Assertion": jwt } : {}), ...(c && method !== "GET" ? { "X-Console": "1" } : {}), ...headers };
  const res = await worker.fetch(new Request("https://forms.tophcomm.systems" + path, { method, headers: h, body }), e);
  return res;
};
const J = async (r) => { try { return await r.json(); } catch { return null; } };

// ---- auth ----
const good = await token();
let r = await call("GET", "/api/admin/state", { jwt: good, e: baseEnv });
check("admin API refuses when Access is not configured (fail closed)", r.status === 503 && (await J(r)).error === "access_not_configured");
r = await call("GET", "/api/admin/state", {});
check("no Access JWT -> 401", r.status === 401);
r = await call("GET", "/api/admin/state", { jwt: await token({}, other.privateKey) });
check("JWT signed by another key -> 401", r.status === 401);
r = await call("GET", "/api/admin/state", { jwt: await token({ exp: Math.floor(Date.now() / 1000) - 3600 }) });
check("expired JWT -> 401", r.status === 401);
r = await call("GET", "/api/admin/state", { jwt: await token({ aud: ["someone-else"] }) });
check("wrong audience -> 401", r.status === 401);
r = await call("GET", "/api/admin/state", { jwt: await token({ iss: "https://evil.cloudflareaccess.com" }) });
check("wrong issuer -> 401", r.status === 401);
r = await call("GET", "/api/admin/state", { jwt: await token({ email: "stranger@x.co" }) });
check("valid JWT for an email outside the admin list -> 401", r.status === 401);
r = await call("GET", "/api/admin/state", { jwt: await token({}, kp.privateKey, { alg: "none" }) });
check("alg other than RS256 -> 401", r.status === 401);
r = await call("GET", "/api/admin/state", { jwt: good + "x" });
check("tampered signature -> 401", r.status === 401);
r = await call("GET", "/api/admin/state", { jwt: good, origin: "https://evil.example" });
check("valid JWT from a foreign Origin -> 403", r.status === 403);
const fetchesBefore = certFetches;
r = await call("GET", "/api/admin/state", { jwt: good });
let st = await J(r);
check("valid admin (case-insensitive email) -> 200 with state", r.status === 200 && st.ok && st.me === "fritz@tophcomm.systems" && st.draft.version === 0 && Array.isArray(st.media));
check("CORS allows credentials for the site only", r.headers.get("Access-Control-Allow-Origin") === ORIGIN && r.headers.get("Access-Control-Allow-Credentials") === "true");
await call("GET", "/api/admin/state", { jwt: good });
check("signing keys are cached", certFetches <= fetchesBefore + 1);
r = await call("OPTIONS", "/api/admin/draft", {});
check("preflight from the site -> 204 without needing auth", r.status === 204 && r.headers.get("Access-Control-Allow-Headers").includes("X-Console"));
r = await call("OPTIONS", "/api/admin/draft", { origin: "https://evil.example" });
check("preflight from a foreign site -> 403", r.status === 403);
r = await call("GET", "/api/admin/login", { jwt: good });
check("login helper redirects to the console", r.status === 302 && r.headers.get("Location") === `${ORIGIN}/console`);

// ---- CSRF ----
r = await call("PUT", "/api/admin/draft", { jwt: good, console: false, body: "{}" });
check("write without X-Console header -> 403", r.status === 403);
r = await call("PUT", "/api/admin/draft", { jwt: good, origin: null, body: "{}" });
check("write without Origin -> 403", r.status === 403);

// ---- draft / publish / rollback ----
const cfg = { design: { concept: "navygold", defaultTheme: "light" }, social: { linkedin: "https://www.linkedin.com/company/tophcommsystems", facebook: "javascript:alert(1)" }, partners: { mode: "show", items: [{ name: "Acme Telecom", url: "https://acme.example" }] }, integrations: { turnstileSiteKey: "0x4AAAAAAABkMYinukE8nzYS", ga4Id: "nonsense" } };
r = await call("PUT", "/api/admin/draft", { jwt: good, body: JSON.stringify(cfg) });
let d = await J(r);
check("draft saved and sanitised", r.status === 200 && d.draft.design.concept === "navygold" && d.draft.social.facebook === undefined && d.draft.integrations.ga4Id === "" && d.issues.length >= 2, JSON.stringify(d.issues.map((i) => i.path)));
r = await call("PUT", "/api/admin/draft", { jwt: good, body: "{nope" });
check("malformed draft -> 400", r.status === 400);
r = await call("PUT", "/api/admin/draft", { jwt: good, body: JSON.stringify({ x: "y".repeat(210000) }) });
check("oversized draft -> 413", r.status === 413);

r = await worker.fetch(new Request("https://forms.tophcomm.systems/api/config", { headers: { Origin: ORIGIN } }), env);
let pubCfg = await J(r);
check("public config is empty until something is published", r.status === 200 && pubCfg.version === 0 && pubCfg.design.concept === "");
check("public config is readable cross-origin and cacheable", r.headers.get("Access-Control-Allow-Origin") === "*" && /max-age=60/.test(r.headers.get("Cache-Control")));

r = await call("POST", "/api/admin/publish", { jwt: good });
d = await J(r);
check("publish -> version 1", r.status === 200 && d.version === 1);
r = await worker.fetch(new Request("https://forms.tophcomm.systems/api/config"), env);
pubCfg = await J(r);
check("published config is served publicly", pubCfg.version === 1 && pubCfg.design.concept === "navygold" && pubCfg.partners.items[0].name === "Acme Telecom");
await call("PUT", "/api/admin/draft", { jwt: good, body: JSON.stringify({ ...cfg, design: { concept: "paper" } }) });
r = await call("POST", "/api/admin/publish", { jwt: good });
check("second publish -> version 2", (await J(r)).version === 2);
r = await call("POST", "/api/admin/rollback", { jwt: good, body: JSON.stringify({ version: 1 }) });
d = await J(r);
check("rollback publishes version 1 again as version 3", r.status === 200 && d.version === 3 && d.published.design.concept === "navygold");
r = await call("POST", "/api/admin/rollback", { jwt: good, body: JSON.stringify({ version: 99 }) });
check("rollback to an unknown version -> 404", r.status === 404);
r = await call("GET", "/api/admin/state", { jwt: good });
st = await J(r);
check("history lists versions newest first with the editor", st.history.map((h) => h.version).join() === "3,2,1" && st.history[0].by === "fritz@tophcomm.systems");

// ---- media ----
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
r = await call("POST", "/api/admin/media", { jwt: good, body: png, headers: { "X-File-Name": "logo%20one.png" } });
d = await J(r);
check("png upload -> id", r.status === 200 && /^[a-f0-9]{24}$/.test(d.id));
const id = d.id;
r = await worker.fetch(new Request(`https://forms.tophcomm.systems/api/media/${id}`), env);
check("image served publicly with safe headers", r.status === 200 && r.headers.get("Content-Type") === "image/png" && r.headers.get("X-Content-Type-Options") === "nosniff" && /sandbox/.test(r.headers.get("Content-Security-Policy")) && /immutable/.test(r.headers.get("Cache-Control")));
const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
r = await call("POST", "/api/admin/media", { jwt: good, body: svg, headers: { "Content-Type": "image/svg+xml" } });
check("SVG upload refused (can carry script) -> 415", r.status === 415);
r = await call("POST", "/api/admin/media", { jwt: good, body: Buffer.from("<html><script>1</script></html>"), headers: { "Content-Type": "image/png" } });
check("HTML disguised as png refused (magic bytes) -> 415", r.status === 415);
r = await call("POST", "/api/admin/media", { jwt: good, body: Buffer.concat([png, Buffer.alloc(1_600_000)]) });
check("image over 1.5 MB -> 413", r.status === 413);
r = await call("POST", "/api/admin/media", { jwt: good, body: new Uint8Array(0) });
check("empty upload -> 400", r.status === 400);
r = await call("GET", "/api/admin/state", { jwt: good });
st = await J(r);
check("library lists the upload with its clean name", st.media.length === 1 && st.media[0].name === "logo one.png" && st.media[0].type === "image/png");
r = await worker.fetch(new Request("https://forms.tophcomm.systems/api/media/" + "0".repeat(24)), env);
check("unknown image -> 404", r.status === 404);
r = await worker.fetch(new Request("https://forms.tophcomm.systems/api/media/../admin/state"), env);
check("path tricks on the media route do not reach admin data", r.status === 404 || r.status === 401 || r.status === 403 || r.status === 503);
r = await call("DELETE", `/api/admin/media/${id}`, { jwt: good });
check("delete image", r.status === 200 && (await worker.fetch(new Request(`https://forms.tophcomm.systems/api/media/${id}`), env)).status === 404);

// ---- activity log and announcement ----
r = await call("GET", "/api/admin/state", { jwt: good });
st = await J(r);
check("activity log records admin actions, newest first, with who did it", Array.isArray(st.activity) && st.activity.length >= 3 && st.activity[0].action === "image_deleted" && st.activity.every((a) => a.by && a.at));
r = await call("PUT", "/api/admin/draft", { jwt: good, body: JSON.stringify({ announcement: { enabled: true, text: "Hello <b>x</b>", url: "javascript:alert(1)", tone: "evil" } }) });
let ann = (await J(r)).draft.announcement;
check("announcement: text kept as text, bad link and tone dropped", ann.enabled === true && ann.url === "" && ann.tone === "info" && ann.text.includes("<b>"));
r = await call("PUT", "/api/admin/draft", { jwt: good, body: JSON.stringify({ announcement: { enabled: true, text: "" } }) });
const j2 = await J(r);
check("announcement: cannot be switched on with no message", j2.draft.announcement.enabled === false && j2.issues.some((i) => i.path === "announcement.text"));

// ---- write rate limit ----
let limited = 0;
for (let i = 0; i < 130; i++) { const x = await call("PUT", "/api/admin/draft", { jwt: good, body: "{}" }); if (x.status === 429) limited++; }
check("admin writes are rate limited (429 after 120 an hour)", limited > 0 && limited <= 130);
r = await call("GET", "/api/admin/state", { jwt: good });
check("reads are not rate limited", r.status === 200);

// ---- routing keeps the form endpoint intact ----
r = await worker.fetch(new Request("https://forms.tophcomm.systems/api/nope"), env);
check("unknown /api path -> 404", r.status === 404);
r = await worker.fetch(new Request("https://forms.tophcomm.systems/health"), env);
check("health endpoint still works", r.status === 200);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
