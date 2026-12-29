#!/usr/bin/env node
// Sets up Cloudflare for tophcomm.systems through the Cloudflare API. Safe to run again: it only creates what is missing.
//
//   CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... node scripts/cloudflare-bootstrap.mjs [--plan] [--write-wrangler] [--restore-only]
//
//   --plan             print what would change, change nothing
//   --write-wrangler   write the KV id, Access team domain and AUD into workers/contact-form/wrangler.toml
//   --restore-only     only read or create the KV namespace and the Access app (no zone, DNS, email or Turnstile changes); used to rebuild wrangler.toml
//
// The API token needs: Zone Read, Zone Settings Edit, DNS Edit, DNSSEC Edit, Email Routing Rules Edit,
// Account: Workers KV Storage Edit, Turnstile Edit, Access Apps and Policies Edit, Email Routing Addresses Edit.
// Nothing secret is printed. The Turnstile secret is returned once by Cloudflare; it is NOT shown here.
// Put it into the Worker yourself: npx wrangler secret put TURNSTILE_SECRET  (see docs/CLOUDFLARE-SETUP.md).
//
// NOTE: written against Cloudflare's published API, tested here only against a fake. Run with --plan first.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const DOMAIN = "tophcomm.systems";
export const FORWARD_TO = "ffs.fssoftwares@gmail.com";
export const ADMINS = ["ffs.fssoftwares@gmail.com", "fritz@tophcomm.systems"];
export const GITHUB_OWNER = "ffsfssoftwares-official";
export const ALIASES = ["hello", "sales", "support", "security", "privacy", "fritz", "firenze", "discovery", ...Array.from({ length: 5 }, (_, i) => `reserved${i + 1}`)];
const PAGES_A = ["185.199.108.153", "185.199.109.153", "185.199.110.153", "185.199.111.153"];
const PAGES_AAAA = ["2606:50c0:8000::153", "2606:50c0:8001::153", "2606:50c0:8002::153", "2606:50c0:8003::153"];

export async function bootstrap({ fetchImpl = fetch, token, accountId, plan = false, restoreOnly = false, log = console.log } = {}) {
  if (!token || !accountId) throw new Error("Set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID.");
  const out = { kvId: "", turnstileSiteKey: "", accessAud: "", accessTeamDomain: "", dnssecDs: "", needsVerification: [] };

  async function api(method, path, body) {
    const res = await fetchImpl(`https://api.cloudflare.com/client/v4${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!json.success) throw new Error(`${method} ${path} failed: ${(json.errors ?? []).map((e) => `${e.code} ${e.message}`).join("; ") || res.status}`);
    return json.result;
  }
  const step = (s) => log(`${plan ? "[plan] " : ""}${s}`);
  const write = async (method, path, body, what) => {
    step(what);
    return plan ? null : api(method, path, body);
  };

  // ---- KV. In restore mode the token may lack Account > Workers KV Storage; the launcher then reads the id through Wrangler instead.
  async function doKv() {
    try {
      const kv = await api("GET", `/accounts/${accountId}/storage/kv/namespaces?per_page=100`);
      let ns = kv.find((n) => n.title === "FORMS_KV");
      if (!ns) ns = await write("POST", `/accounts/${accountId}/storage/kv/namespaces`, { title: "FORMS_KV" }, "KV namespace FORMS_KV");
      out.kvId = ns?.id ?? "";
    } catch (e) {
      if (!restoreOnly) throw e;
      out.kvId = "";
      log(`! KV namespace not read: ${String(e.message).split(" failed: ")[1] ?? e.message}`);
      out.needsVerification.push("The token cannot use KV namespaces, so the launcher reads the id through your Wrangler sign-in instead. To let this script do it, add Account > Workers KV Storage > Edit to the token (Edit the token, do not Roll it).");
    }
  }

  // ---- Access (protects the console API)
  async function doAccess() {
    const org = await api("GET", `/accounts/${accountId}/access/organizations`).catch(() => null);
    out.accessTeamDomain = org?.auth_domain ?? "";
    if (!out.accessTeamDomain) out.needsVerification.push("Zero Trust is not set up on this account. Open one.dash.cloudflare.com, choose a team name (free plan), then run this script again.");
    else {
      const apps = await api("GET", `/accounts/${accountId}/access/apps?per_page=100`);
      let app = apps.find((a) => a.name === "Tophcomm console API");
      if (!app) {
        app = await write("POST", `/accounts/${accountId}/access/apps`, {
          name: "Tophcomm console API", type: "self_hosted", domain: `forms.${DOMAIN}/api/admin`, session_duration: "12h",
          options_preflight_bypass: true, http_only_cookie_attribute: true, same_site_cookie_attribute: "lax",
          policies: [{ name: "Administrators", decision: "allow", include: ADMINS.map((email) => ({ email: { email } })) }],
        }, "Access application 'Tophcomm console API' (admins only)");
      }
      out.accessAud = app?.aud ?? "";
    }
  }

  if (restoreOnly) { await doKv(); await doAccess(); return out; }

  // ---- zone
  const zones = await api("GET", `/zones?name=${DOMAIN}&account.id=${accountId}`);
  if (!zones.length) throw new Error(`The zone ${DOMAIN} is not in this account. Add the site in Cloudflare and point the Namecheap nameservers first.`);
  const zone = zones[0].id;
  if (zones[0].status !== "active") log(`! Zone status is "${zones[0].status}". Finish the nameserver change at Namecheap; some steps may fail until it is active.`);

  // ---- zone settings
  for (const [id, value] of [["ssl", "strict"], ["always_use_https", "on"], ["min_tls_version", "1.2"], ["tls_1_3", "on"], ["automatic_https_rewrites", "on"], ["browser_check", "on"]]) {
    await write("PATCH", `/zones/${zone}/settings/${id}`, { value }, `zone setting ${id} = ${value}`);
  }
  await write("PATCH", `/zones/${zone}/settings/security_header`, { value: { strict_transport_security: { enabled: true, max_age: 15552000, include_subdomains: true, preload: false, nosniff: true } } }, "HSTS (6 months, subdomains, nosniff)");

  // ---- DNS for GitHub Pages
  const records = await api("GET", `/zones/${zone}/dns_records?per_page=200`);
  const has = (type, name, content) => records.some((r) => r.type === type && r.name === name && (content === undefined || r.content === content));
  for (const ip of PAGES_A) if (!has("A", DOMAIN, ip)) await write("POST", `/zones/${zone}/dns_records`, { type: "A", name: DOMAIN, content: ip, proxied: true, ttl: 1 }, `DNS A ${DOMAIN} -> ${ip}`);
  for (const ip of PAGES_AAAA) if (!has("AAAA", DOMAIN, ip)) await write("POST", `/zones/${zone}/dns_records`, { type: "AAAA", name: DOMAIN, content: ip, proxied: true, ttl: 1 }, `DNS AAAA ${DOMAIN} -> ${ip}`);
  if (!has("CNAME", `www.${DOMAIN}`)) await write("POST", `/zones/${zone}/dns_records`, { type: "CNAME", name: `www.${DOMAIN}`, content: `${GITHUB_OWNER}.github.io`, proxied: true, ttl: 1 }, `DNS CNAME www -> ${GITHUB_OWNER}.github.io`);
  for (const issuer of ["letsencrypt.org", "digicert.com", "pki.goog", "sectigo.com"]) {
    if (!records.some((r) => r.type === "CAA" && r.content?.includes(issuer))) await write("POST", `/zones/${zone}/dns_records`, { type: "CAA", name: DOMAIN, data: { flags: 0, tag: "issue", value: issuer }, ttl: 3600 }, `DNS CAA issue ${issuer}`);
  }
  if (!records.some((r) => r.type === "CAA" && r.data?.tag === "iodef" || r.content?.includes("iodef"))) await write("POST", `/zones/${zone}/dns_records`, { type: "CAA", name: DOMAIN, data: { flags: 0, tag: "iodef", value: `mailto:security@${DOMAIN}` }, ttl: 3600 }, "DNS CAA iodef");

  // ---- DNSSEC
  try {
    const d = plan ? null : await api("PATCH", `/zones/${zone}/dnssec`, { status: "active" });
    step("DNSSEC enabled");
    if (d?.ds) out.dnssecDs = d.ds;
  } catch (e) {
    log(`! DNSSEC: ${e.message}`);
  }

  // ---- Email Routing
  await write("POST", `/zones/${zone}/email/routing/enable`, {}, "Email Routing enabled (adds MX and SPF records)").catch((e) => log(`! Email Routing enable: ${e.message}`));
  // The destination address needs Account > Email Routing Addresses > Edit. Without it this step is skipped, not fatal:
  // the Gmail address was verified earlier, so forwarding keeps working and the rest of the setup carries on.
  let addresses = null;
  try { addresses = await api("GET", `/accounts/${accountId}/email/routing/addresses?per_page=50`); }
  catch (e) { log(`! destination address skipped: ${e.message}. Add Account > Email Routing Addresses > Edit to the token to manage it from here.`); }
  if (addresses) {
    const dest = addresses.find((a) => a.email === FORWARD_TO);
    if (!dest) {
      try {
        await write("POST", `/accounts/${accountId}/email/routing/addresses`, { email: FORWARD_TO }, `destination address ${FORWARD_TO}`);
        out.needsVerification.push(`Open the verification email Cloudflare sends to ${FORWARD_TO} and click the link. Routing does not forward until you do.`);
      } catch (e) { log(`! destination address not added: ${e.message}`); }
    } else if (!dest.verified) {
      out.needsVerification.push(`${FORWARD_TO} is added but not verified. Click the link in Cloudflare's email.`);
    }
  }
  const rules = await api("GET", `/zones/${zone}/email/routing/rules?per_page=50`).catch(() => []);
  for (const alias of ALIASES) {
    const addr = `${alias}@${DOMAIN}`;
    if (rules.some((r) => r.matchers?.some((m) => m.value === addr))) continue;
    await write("POST", `/zones/${zone}/email/routing/rules`, {
      name: `${alias} -> ${FORWARD_TO}`, enabled: true,
      matchers: [{ type: "literal", field: "to", value: addr }],
      actions: [{ type: "forward", value: [FORWARD_TO] }],
    }, `email alias ${addr} -> ${FORWARD_TO}`);
  }

  await doKv();

  // ---- Turnstile
  const widgets = await api("GET", `/accounts/${accountId}/challenges/widgets?per_page=50`).catch(() => []);
  let widget = widgets.find((w) => w.name === "Tophcomm forms");
  if (!widget) widget = await write("POST", `/accounts/${accountId}/challenges/widgets`, { name: "Tophcomm forms", domains: [DOMAIN, `www.${DOMAIN}`], mode: "managed" }, "Turnstile widget 'Tophcomm forms'");
  out.turnstileSiteKey = widget?.sitekey ?? "";
  if (widget?.secret) out.needsVerification.push("Cloudflare returned the Turnstile secret just now. It is not printed here. Re-create it in the dashboard (Turnstile > Tophcomm forms > Rotate secret) and run: npx wrangler secret put TURNSTILE_SECRET");

  await doAccess();
  return out;
}

function patchWrangler(file, out) {
  let t = readFileSync(file, "utf8");
  if (out.kvId) t = t.replace(/id = "[^"]*"/, `id = "${out.kvId}"`);
  if (out.accessTeamDomain) t = t.replace(/ACCESS_TEAM_DOMAIN = "[^"]*"/, `ACCESS_TEAM_DOMAIN = "${out.accessTeamDomain}"`);
  if (out.accessAud) t = t.replace(/ACCESS_AUD = "[^"]*"/, `ACCESS_AUD = "${out.accessAud}"`);
  writeFileSync(file, t);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const plan = process.argv.includes("--plan");
  try {
    const restoreOnly = process.argv.includes("--restore-only");
    const out = await bootstrap({ token: process.env.CLOUDFLARE_API_TOKEN, accountId: process.env.CLOUDFLARE_ACCOUNT_ID, plan, restoreOnly });
    console.log("\n--- Values (all public) ---");
    console.log(`KV namespace id        : ${out.kvId || (restoreOnly ? "(read through Wrangler next)" : "(not created)")}`);
    if (!restoreOnly) console.log(`Turnstile SITE key     : ${out.turnstileSiteKey || "(not created)"}   -> Actions variable VITE_TURNSTILE_SITE_KEY, or Console > Integrations`);
    console.log(`Access team domain     : ${out.accessTeamDomain || "(none)"}`);
    console.log(`Access AUD tag         : ${out.accessAud || "(none)"}`);
    if (out.dnssecDs) console.log(`DNSSEC DS record       : ${out.dnssecDs}   -> add at Namecheap (Domain > Advanced DNS > DNSSEC)`);
    if (out.needsVerification.length) console.log("\nStill needs you:\n" + out.needsVerification.map((s) => ` - ${s}`).join("\n"));
    if (!plan && process.argv.includes("--write-wrangler")) {
      const f = "workers/contact-form/wrangler.toml";
      if (existsSync(f)) { patchWrangler(f, out); console.log(`\nUpdated ${f}`); }
    }
  } catch (e) {
    console.error(`cloudflare-bootstrap: ${e.message}`);
    process.exit(1);
  }
}
