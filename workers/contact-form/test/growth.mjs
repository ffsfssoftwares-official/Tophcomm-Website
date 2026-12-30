// Search visibility: the IndexNow ping (our own URLs only, one call per 10 minutes) and its public key file.
import worker from "../.test-build/worker.mjs";
import { webcrypto } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";

const ORIGIN = "https://tophcomm.systems";
const TEAM = "tophcomm.cloudflareaccess.com", AUD = "aud-tag-123", ADMIN = "fritz@tophcomm.systems";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log((ok ? "PASS  " : "FAIL  ") + n + (d ? "  | " + d : "")); ok ? pass++ : fail++; };

const store = new Map();
const kv = { get: async (k) => (store.has(k) ? store.get(k) : null), put: async (k, v) => { store.set(k, v); }, delete: async (k) => { store.delete(k); }, list: async ({ prefix }) => ({ keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }) };
const subtle = webcrypto.subtle;
const kp = await subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const jwk = { ...(await subtle.exportKey("jwk", kp.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
const t0 = Math.floor(Date.now() / 1000);
const data = `${b64({ alg: "RS256", kid: "k1", typ: "JWT" })}.${b64({ iss: `https://${TEAM}`, aud: [AUD], email: ADMIN, exp: t0 + 600, iat: t0 })}`;
const jwt = `${data}.${Buffer.from(await subtle.sign("RSASSA-PKCS1-v1_5", kp.privateKey, Buffer.from(data))).toString("base64url")}`;

let pings = []; let ixStatus = 200;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u === `https://${TEAM}/cdn-cgi/access/certs`) return new Response(JSON.stringify({ keys: [jwk] }));
  if (u === "https://api.indexnow.org/IndexNow") { pings.push(JSON.parse(init.body)); return new Response("", { status: ixStatus }); }
  throw new Error("unexpected fetch " + u);
};
const env = { ALLOWED_ORIGINS: ORIGIN, MAIL_FROM: "forms@tophcomm.systems", MAIL_TO: "t@x.co", IP_HASH_SALT: "p", FORMS_KV: kv, ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_EMAILS: ADMIN };
const post = (body, e = env, auth = true) => worker.fetch(new Request("https://forms.tophcomm.systems/api/admin/indexnow", { method: "POST", headers: { Origin: ORIGIN, "X-Console": "1", "Content-Type": "application/json", ...(auth ? { "Cf-Access-Jwt-Assertion": jwt } : {}) }, body: JSON.stringify(body) }), e);
const J = async (r) => { try { return await r.json(); } catch { return null; } };

let r = await post({ urls: ["https://tophcomm.systems/"] }, env, false);
check("indexnow: no Access token, no ping (401)", r.status === 401 && pings.length === 0);

r = await post({ urls: [] });
check("indexnow: an empty list is refused", r.status === 400 && (await J(r)).error === "no_urls");
r = await post({ urls: ["https://evil.example/", "http://tophcomm.systems/a", "https://user:pw@tophcomm.systems/", "https://tophcomm.systems:8443/x", 5, "not a url"] });
check("indexnow: foreign hosts, http, credentials, ports and junk are all dropped, so nothing is sent", r.status === 400 && pings.length === 0);

r = await post({ urls: ["https://tophcomm.systems/", "https://tophcomm.systems/services/", "https://tophcomm.systems/services/", "https://evil.example/x", "https://tophcomm.systems/insights/choosing-an-erp-for-construction/?utm_source=x"] });
let b = await J(r);
check("indexnow: valid URLs are sent once each, our host only, with the key and its file location", r.status === 200 && b.ok && b.status === 200 && b.count === 3 && pings.length === 1 && pings[0].host === "tophcomm.systems" && pings[0].urlList.length === 3 && pings[0].urlList.every((u) => u.startsWith("https://tophcomm.systems/")) && /^[a-f0-9]{32}$/.test(pings[0].key) && pings[0].keyLocation === `https://tophcomm.systems/${pings[0].key}.txt`);
const keyFile = new URL(`../../../public/${pings[0].key}.txt`, import.meta.url);
check("indexnow: the key file exists on the site and holds exactly the key", existsSync(keyFile) && readFileSync(keyFile, "utf8") === pings[0].key);
r = await post({ urls: ["https://tophcomm.systems/about/"] });
b = await J(r);
check("indexnow: a second call within 10 minutes is refused with the wait time", r.status === 429 && b.error === "wait" && b.retryInSeconds > 500 && pings.length === 1);
store.delete("ix:last"); ixStatus = 202;
b = await J(await post({ urls: ["https://tophcomm.systems/about/"] }));
check("indexnow: 202 (accepted, key check pending) counts as ok", b.ok === true && b.status === 202);
store.delete("ix:last"); ixStatus = 403;
b = await J(await post({ urls: ["https://tophcomm.systems/about/"] }));
check("indexnow: a rejected key is reported as not ok with the status", b.ok === false && b.status === 403);
r = await worker.fetch(new Request("https://forms.tophcomm.systems/api/admin/indexnow", { method: "GET", headers: { Origin: ORIGIN, "Cf-Access-Jwt-Assertion": jwt } }), env);
check("indexnow: GET is not allowed", r.status === 405);

console.log(`\ngrowth: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
