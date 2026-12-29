// Tests cloudflare-bootstrap against a fake Cloudflare API. Proves: idempotent, plan mode writes nothing, no secret is printed.
import assert from "node:assert/strict";
import { bootstrap, ALIASES, DOMAIN, FORWARD_TO } from "./cloudflare-bootstrap.mjs";

function fakeCloudflare() {
  const db = { dns: [], rules: [], addresses: [], kv: [], widgets: [], apps: [], writes: 0, creates: 0 };
  const ok = (result) => new Response(JSON.stringify({ success: true, result }), { status: 200 });
  const fn = async (url, init = {}) => {
    const u = new URL(url), p = u.pathname.replace("/client/v4", ""), m = init.method || "GET";
    const body = init.body ? JSON.parse(init.body) : undefined;
    if (m !== "GET") db.writes++;
    if (m === "POST" && !p.endsWith("/email/routing/enable")) { db.creates++; db.last = p + " " + JSON.stringify(body).slice(0,120); }
    if (p === "/zones") return ok([{ id: "z1", status: "active" }]);
    if (p.includes("/settings/") || p.endsWith("/dnssec")) return ok(p.endsWith("/dnssec") ? { ds: "tophcomm.systems. 3600 IN DS 1 13 2 abc" } : {});
    if (p.endsWith("/dns_records")) { if (m === "GET") return ok(db.dns); db.dns.push({ ...body, content: body.content ?? body.data?.value }); return ok(body); }
    if (p.endsWith("/email/routing/enable")) return ok({});
    if (p.endsWith("/email/routing/addresses")) { if (m === "GET") return ok(db.addresses); db.addresses.push({ email: body.email, verified: null }); return ok(body); }
    if (p.endsWith("/email/routing/rules")) { if (m === "GET") return ok(db.rules); db.rules.push(body); return ok(body); }
    if (p.endsWith("/kv/namespaces")) { if (m === "GET") return ok(db.kv); const n = { id: "kv123", title: body.title }; db.kv.push(n); return ok(n); }
    if (p.endsWith("/challenges/widgets")) { if (m === "GET") return ok(db.widgets); const w = { sitekey: "0xSITEKEY", secret: "SECRET-VALUE-MUST-NOT-PRINT", name: body.name }; db.widgets.push({ sitekey: w.sitekey, name: w.name }); return ok(w); }
    if (p.endsWith("/access/organizations")) return ok({ auth_domain: "ffs.cloudflareaccess.com" });
    if (p.endsWith("/access/apps")) { if (m === "GET") return ok(db.apps); const a = { aud: "AUD123", name: body.name }; db.apps.push(a); return ok(a); }
    return new Response(JSON.stringify({ success: false, errors: [{ code: 1, message: "unexpected " + m + " " + p }] }), { status: 404 });
  };
  return { fn, db };
}

const lines = [];
const log = (s) => lines.push(s);
const { fn, db } = fakeCloudflare();

const plan = await bootstrap({ fetchImpl: fn, token: "t", accountId: "a", plan: true, log });
assert.equal(db.writes, 0, "plan mode must not write");
assert.ok(lines.some((l) => l.startsWith("[plan]")));

const first = await bootstrap({ fetchImpl: fn, token: "t", accountId: "a", log });
assert.equal(first.kvId, "kv123");
assert.equal(first.turnstileSiteKey, "0xSITEKEY");
assert.equal(first.accessAud, "AUD123");
assert.equal(first.accessTeamDomain, "ffs.cloudflareaccess.com");
assert.equal(db.rules.length, ALIASES.length, "one rule per alias");
assert.equal(ALIASES.length, 13, "8 named aliases + 5 reserved");
for (const a of ["hello", "sales", "support", "security", "privacy", "fritz", "firenze", "discovery", "reserved1", "reserved5"]) assert.ok(db.rules.some((r) => r.matchers[0].value === `${a}@${DOMAIN}`), a);
assert.ok(db.rules.every((r) => r.actions[0].value[0] === FORWARD_TO), "every alias forwards to the Gmail inbox");
assert.ok(first.needsVerification.some((s) => s.includes(FORWARD_TO)), "tells the owner to verify the Gmail address");
assert.ok(db.dns.some((d) => d.type === "A" && d.content === "185.199.108.153") && db.dns.some((d) => d.type === "CAA"));

const createsAfterFirst = db.creates;
const second = await bootstrap({ fetchImpl: fn, token: "t", accountId: "a", log });
assert.equal(db.creates - createsAfterFirst, 0, `second run must create nothing, created ${db.creates - createsAfterFirst}: ${db.last}`);
assert.equal(second.kvId, "kv123");

assert.ok(!JSON.stringify([...lines, first, second]).includes("SECRET-VALUE-MUST-NOT-PRINT"), "the Turnstile secret must never be printed or returned");
// A token without Account > Email Routing Addresses > Edit must not stop the whole setup.
{
  const { fn: inner, db: db2 } = fakeCloudflare();
  const denied = async (url, init = {}) => {
    const u = new URL(url);
    if (u.pathname.endsWith("/email/routing/addresses")) return new Response(JSON.stringify({ success: false, errors: [{ code: 10000, message: "Authentication error" }] }), { status: 403 });
    return inner(url, init);
  };
  const noPerm = []; const res = await bootstrap({ fetchImpl: denied, token: "t", accountId: "a", log: (x) => noPerm.push(x) });
  assert.equal(res.kvId, "kv123", "the rest of the setup still completes");
  assert.equal(db2.rules.length, ALIASES.length, "aliases are still created");
  assert.ok(noPerm.some((l) => /destination address skipped/.test(l) && /Email Routing Addresses/.test(l)), "the skipped step is explained");
}
await assert.rejects(() => bootstrap({ fetchImpl: fn, token: "", accountId: "" }), /CLOUDFLARE_API_TOKEN/);
console.log("bootstrap: all checks passed (idempotent, plan mode silent, no secret output)");
