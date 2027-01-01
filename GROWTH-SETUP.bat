@echo off
setlocal EnableExtensions
title Tophcomm Systems - Auto-replies, follow-ups and search visibility
cd /d "%~dp0"
set "GOLIVE_ROOT=%~dp0"
set "GOLIVE_SELF=%~f0"
set "GOLIVE_ARGS=%*"
echo.
echo   Tophcomm Systems ^| FS Softwares  -  auto-replies, follow-up emails, social links and search visibility
echo   Worker + Resend + optional Google Search Console + site deploy + live checks, in one run.
echo   Folder: %~dp0
echo.
if not exist "%~dp0package.json" (
  echo   package.json was not found next to this file.
  echo   Unzip the whole project first, then double-click GROWTH-SETUP.bat inside the project folder.
  pause
  exit /b 2
)
where powershell >nul 2>nul
if errorlevel 1 (
  echo   Windows PowerShell was not found on this computer.
  pause
  exit /b 3
)
echo   Have ready: a Resend key (resend.com > API Keys > Create API Key > Full access), pasted once at a hidden prompt. Enter skips it.
echo   Also ready: your Cloudflare API token, and (optional) the Google Search Console verification line. Click Allow in the Wrangler tab within two minutes.
echo   Takes about 12 minutes. Nothing is emailed to visitors until you switch Follow-ups on in the console.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:GOLIVE_SELF); $i=$t.IndexOf('::PS'+'-BEGIN'); $sb=[ScriptBlock]::Create($t.Substring($i+10)); $h=@{}; $a=@($env:GOLIVE_ARGS -split '\s+' | Where-Object { $_ }); for($k=0;$k -lt $a.Count;$k++){ $n=$a[$k].TrimStart('-'); if(($n -eq 'From' -or $n -eq 'Only') -and ($k+1) -lt $a.Count){ $k++; $h[$n]=$a[$k] } else { $h[$n]=$true } }; $h['Growth']=$true; & $sb @h"
set "RC=%ERRORLEVEL%"
echo.
if "%RC%"=="0" (
  echo   Finished. Read the numbered list at the end, then open the console: Follow-ups and Growth tabs. The log is in the go-live-logs folder.
) else (
  echo   Stopped. Read the message above, fix it, then double-click GROWTH-SETUP.bat again: every step is safe to repeat.
)
pause
exit /b %RC%
::MJS-BEGIN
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
::MJS-END
::PS-BEGIN
# Tophcomm Systems | FS Softwares - go-live engine.
# Normally started by GO-LIVE.bat (which embeds this file). It can also be run directly:
#   powershell -NoProfile -ExecutionPolicy Bypass -File go-live\go-live.ps1 [-Plan] [-Yes] [-From <phase>] [-Force]
#
# It walks the whole launch in order and can be re-run at any point: finished phases are skipped (see -Force / -From).
# SECRETS (Cloudflare API token, Turnstile secret, Resend key) are typed into this window, held in memory only,
# and sent straight to Cloudflare / the Worker. They are never written to disk, to the log or to git.
# Public values it learns (KV id, Turnstile site key, Access AUD) are kept in .go-live-state.json (git-ignored).
#
# Phases: preflight, verify, inputs, github, cloudflare, email, headers, worker, vars, deploy, domain, checks
#
# NOTE: written for Windows PowerShell 5.1 and PowerShell 7. ASCII only on purpose (it is embedded in a .bat file).
param(
  [switch]$Plan,
  [switch]$Yes,
  [string]$From = '',
  [string]$Only = '',
  [switch]$Force,
  [switch]$CspReportOnly,
  [switch]$FixForm,
  [switch]$FixFormResend,
  [switch]$AddAi,
  [switch]$SetupAll,
  [switch]$Growth,
  [switch]$FixCi
)

$ErrorActionPreference = 'Stop'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }

# ------------------------------------------------------------------ constants
$Domain      = 'tophcomm.systems'
$ForwardTo   = 'ffs.fssoftwares@gmail.com'
$Phases      = @('preflight','verify','inputs','github','cloudflare','email','headers','worker','vars','deploy','domain','checks')
$PagesA      = @('185.199.108.153','185.199.109.153','185.199.110.153','185.199.111.153')
$PagesAAAA   = @('2606:50c0:8000::153','2606:50c0:8001::153','2606:50c0:8002::153','2606:50c0:8003::153')
$CfBase      = if ($env:GOLIVE_CF_API) { $env:GOLIVE_CF_API } else { 'https://api.cloudflare.com/client/v4' }
$ResendBase  = if ($env:GOLIVE_RESEND_API) { $env:GOLIVE_RESEND_API } else { 'https://api.resend.com' }
$SiteBase    = if ($env:GOLIVE_SITE_BASE) { $env:GOLIVE_SITE_BASE } else { "https://$Domain" }
$FormsBase   = if ($env:GOLIVE_FORMS_BASE) { $env:GOLIVE_FORMS_BASE } else { "https://forms.$Domain" }
$Root        = if ($env:GOLIVE_ROOT) { $env:GOLIVE_ROOT } else { Split-Path -Parent $PSScriptRoot }
$Root        = $Root.TrimEnd('\','/')
$StateFile   = Join-Path $Root '.go-live-state.json'
$ConfigFile  = Join-Path $Root 'go-live.config.json'
$LogDir      = Join-Path $Root 'go-live-logs'
$script:CfToken = ''
$script:ResendKey = ''
$script:ResendSkipped = $false
$script:Results = New-Object System.Collections.ArrayList

if (-not (Test-Path -LiteralPath (Join-Path $Root 'package.json'))) {
  Write-Host "package.json not found in $Root. Run GO-LIVE.bat from the unzipped project folder." -ForegroundColor Red
  exit 2
}
# Windows .cmd shims (npm, tsc, vite...) break when the folder path holds & ^ % ! ( ) or similar, and are fragile with spaces.
# Only letters, digits, dot, underscore and hyphen are allowed in the path; anything else stops here with the fix.
$SafePath = '^[A-Za-z]:\\[A-Za-z0-9._\\-]*$'
if ($Root -notmatch $SafePath) {
  Write-Host ''
  Write-Host "  [FAIL] This folder path is not safe for the build tools:" -ForegroundColor Red
  Write-Host "         $Root" -ForegroundColor Red
  Write-Host '         Windows breaks npm and tsc when a folder name contains a space, & ^ % ! ( ) or similar characters.' -ForegroundColor Yellow
  Write-Host '  What to do: copy the project to a plain path, then run GO-LIVE.bat from the copy. In a Command Prompt:' -ForegroundColor Yellow
  Write-Host ('    robocopy "{0}" "C:\tophcomm-systems" /E /XD node_modules' -f $Root) -ForegroundColor White
  Write-Host '    cd /d C:\tophcomm-systems' -ForegroundColor White
  Write-Host '    GO-LIVE.bat' -ForegroundColor White
  Write-Host '  Nothing was changed. Your settings file and progress are copied with the folder.' -ForegroundColor Yellow
  exit 2
}
# Patterns for the public values typed into the window. A wrong answer is refused and asked again (a real run once got
# a GitHub link at the owner question, and every later answer shifted by one).
$RxOwner = '^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$'
$RxRepo  = '^[A-Za-z0-9._-]{1,100}$'
$RxAcct  = '^[0-9a-f]{32}$'
$RxGoogle = '^(google-site-verification=)?[A-Za-z0-9_-]{20,100}$'
$RxCal   = '^[A-Za-z0-9._-]+/[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)?$'
$RxGa4   = '^G-[A-Za-z0-9]{4,20}$'
$RxCfTok = '^[A-Za-z0-9]{16,64}$'
Set-Location -LiteralPath $Root

# ------------------------------------------------------------------ output helpers
function Write-Phase([string]$n, [string]$title) { Write-Host ''; Write-Host ('=' * 78) -ForegroundColor DarkCyan; Write-Host ("  PHASE {0}  {1}" -f $n, $title) -ForegroundColor Cyan; Write-Host ('=' * 78) -ForegroundColor DarkCyan }
function Write-Info([string]$m) { Write-Host "  $m" }
function Write-Ok([string]$m)   { Write-Host "  [ OK ] $m" -ForegroundColor Green }
function Write-Warn2([string]$m){ Write-Host "  [WARN] $m" -ForegroundColor Yellow; [void]$script:Results.Add("WARN  $m") }
function Write-Bad([string]$m)  { Write-Host "  [FAIL] $m" -ForegroundColor Red }
function Write-PlanLine([string]$m) { Write-Host "  [plan] $m" -ForegroundColor Magenta }
function Stop-GoLive([string]$m, [string]$fix) {
  Write-Host ''
  Write-Bad $m
  if ($fix) { Write-Host "  What to do: $fix" -ForegroundColor Yellow }
  if ($AddAi) { Write-Host '  Fix that, then run ADD-AI-ANALYTICS.bat again.' -ForegroundColor Yellow } elseif ($FixForm -or $FixFormResend) { Write-Host '  Fix that, then run FIX-FORM.bat again.' -ForegroundColor Yellow } else { Write-Host '  Fix that, then run GO-LIVE.bat again. It resumes where it stopped.' -ForegroundColor Yellow }
  throw 'GOLIVE_STOP'
}

# ------------------------------------------------------------------ state and config
$State = @{}
if (Test-Path -LiteralPath $StateFile) {
  try { $o = Get-Content -LiteralPath $StateFile -Raw | ConvertFrom-Json; foreach ($p in $o.PSObject.Properties) { $State[$p.Name] = $p.Value } } catch { $State = @{} }
}
if (-not $State.ContainsKey('done')) { $State['done'] = @() }
function Save-State { if (-not $Plan) { ($State | ConvertTo-Json -Depth 6) | Set-Content -LiteralPath $StateFile -Encoding ASCII } }
function Is-Done([string]$p) { return (@($State['done']) -contains $p) -and -not $Force }
function Mark-Done([string]$p) { if (-not $Plan -and -not (@($State['done']) -contains $p)) { $State['done'] = @($State['done']) + $p; Save-State } }
function Get-State([string]$k, $default = '') { if ($State.ContainsKey($k) -and $null -ne $State[$k]) { return $State[$k] } else { return $default } }
function Set-State([string]$k, $v) { $State[$k] = $v; Save-State }

$Config = @{}
if (Test-Path -LiteralPath $ConfigFile) {
  try { $o = Get-Content -LiteralPath $ConfigFile -Raw | ConvertFrom-Json; foreach ($p in $o.PSObject.Properties) { $Config[$p.Name] = $p.Value } } catch { Write-Host "  go-live.config.json could not be read: $($_.Exception.Message)" -ForegroundColor Yellow }
}
function Cfg([string]$k, $default = '') { if ($Config.ContainsKey($k) -and $null -ne $Config[$k] -and "$($Config[$k])" -ne '') { return $Config[$k] } else { return $default } }

# ------------------------------------------------------------------ prompts
function Ask([string]$prompt, [string]$default = '') {
  if ($Yes) { return $default }
  $suffix = ''
  if ($default) { $suffix = " [$default]" }
  $a = Read-Host "  $prompt$suffix"
  if ([string]::IsNullOrWhiteSpace($a)) { return $default }
  return $a.Trim()
}
# Reads a line WITHOUT showing it. Used for every yes/no and "press Enter" prompt, because a key pasted
# there by mistake (it happens) would otherwise be printed on screen and end up in screenshots.
function Read-Hidden([string]$prompt) {
  $s = Read-Host $prompt -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { $v = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
  if ($v -and $v.Trim().Length -ge 30 -and $v.Trim() -match '^[A-Za-z0-9_-]+$') {
    Write-Host '  That looked like a key or token. It was not shown or saved, and it is ignored here.' -ForegroundColor Yellow
    return ''
  }
  return $v
}
function Confirm-Step([string]$q, [bool]$default = $true) {
  if ($Yes) { return $default }
  $d = if ($default) { 'Y/n' } else { 'y/N' }
  $a = Read-Hidden "  $q ($d, typing is hidden)"
  if ([string]::IsNullOrWhiteSpace($a)) { return $default }
  return ($a.Trim().ToLower().StartsWith('y'))
}

function Parse-GitHubRef([string]$v) {
  # Accepts "owner", "owner/repo" or a github.com link (with or without .git) and returns Owner and Repo, or $null.
  $x = "$v".Trim()
  if (-not $x) { return $null }
  $x = $x -replace '^https?://(www\.)?github\.com/', ''
  $x = $x -replace '^github\.com/', ''
  $x = $x.TrimEnd('/')
  $x = $x -replace '\.git$', ''
  $parts = @($x -split '/')
  if ($parts.Count -lt 1 -or $parts.Count -gt 2) { return $null }
  if ($parts[0] -notmatch $RxOwner) { return $null }
  $r = ''
  if ($parts.Count -eq 2) {
    if ($parts[1] -notmatch $RxRepo) { return $null }
    $r = $parts[1]
  }
  return [pscustomobject]@{ Owner = $parts[0]; Repo = $r }
}
function Ask-Valid([string]$prompt, [string]$default, [string]$rx, [string]$hint, [switch]$Optional, [string]$Strip = '') {
  $opt = ($Optional -or $Plan)
  $d = $default
  if ($d -and ($d -notmatch $rx)) { $d = '' }
  while ($true) {
    $a = Ask $prompt $d
    if ($Strip) { $a = $a -replace $Strip, '' }
    if (-not $a -and $opt) { return '' }
    if ($a -and ($a -match $rx)) { return $a }
    if ($Yes) { Stop-GoLive "The value for '$prompt' is not valid." $hint }
    Write-Bad "That does not look right. $hint"
    if ($a -match $RxAcct -and $rx -ne $RxAcct) { Write-Info 'That is a 32-character Cloudflare Account ID. It belongs at the Account ID question.' }
    $d = ''
  }
}
function Pause-Step([string]$msg) {
  if ($Yes) { return }
  [void](Read-Hidden "  $msg  (press Enter to continue)")
}
function Ask-Secret([string]$prompt, [string]$envName) {
  $fromEnv = [Environment]::GetEnvironmentVariable($envName)
  if ($fromEnv) { return $fromEnv }
  if ($Yes) { return '' }
  $s = Read-Host "  $prompt (typing is hidden; Enter to skip)" -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}

# ------------------------------------------------------------------ native commands
function Refresh-Path {
  $m = [Environment]::GetEnvironmentVariable('Path', 'Machine'); $u = [Environment]::GetEnvironmentVariable('Path', 'User')
  $env:Path = (@($m, $u) | Where-Object { $_ }) -join ';'
}
function Have([string]$exe) { return [bool](Get-Command $exe -ErrorAction SilentlyContinue) }

# Runs a command, shows its output (dimmed) and returns @{Code; Out}. Never throws on a non-zero exit.
function Invoke-Native {
  param([string]$Exe, [string[]]$Arguments = @(), [switch]$Quiet, $StdIn = $null)
  if (-not (Have $Exe)) { return [pscustomobject]@{ Code = 127; Out = "$Exe was not found" } }
  $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  $lines = New-Object System.Collections.ArrayList
  $code = 0
  try {
    if ($null -ne $StdIn) { $raw = $StdIn | & $Exe @Arguments 2>&1 } else { $raw = & $Exe @Arguments 2>&1 }
    foreach ($l in $raw) { $s = "$l"; [void]$lines.Add($s); if (-not $Quiet) { Write-Host "      $s" -ForegroundColor DarkGray } }
    $code = $LASTEXITCODE
  } finally { $ErrorActionPreference = $old }
  if ($null -eq $code) { $code = 0 }
  return [pscustomobject]@{ Code = [int]$code; Out = ($lines -join "`n") }
}
# For commands that ask questions or open a browser (gh auth login, wrangler login): output goes straight to the window.
function Invoke-Interactive {
  param([string]$Exe, [string[]]$Arguments = @())
  $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { & $Exe @Arguments | Out-Host } finally { $ErrorActionPreference = $old }
  if ($null -eq $LASTEXITCODE) { return 0 }
  return [int]$LASTEXITCODE
}
function Must([string]$what, $r, [string]$fix = '') {
  if ($r.Code -ne 0) {
    # Long test output scrolls away, so repeat just the failing lines right above the stop message.
    $bad = @(($r.Out -split "`n") | Where-Object { $_ -match '^\s*(FAIL|\[FAIL\]|Error:|ERROR)' } | Select-Object -First 12)
    if ($bad.Count -gt 0) {
      Write-Host ''
      Write-Host '  The failing lines were:' -ForegroundColor Yellow
      foreach ($b in $bad) { Write-Host ("    " + $b.Trim()) -ForegroundColor Red }
    }
    Stop-GoLive "$what failed (exit code $($r.Code))." $fix
  }
}

# ------------------------------------------------------------------ Cloudflare and Resend REST
function Read-ApiError($err) {
  $msg = $err.Exception.Message
  try { if ($err.ErrorDetails -and $err.ErrorDetails.Message) { return $err.ErrorDetails.Message } } catch { }
  try {
    $resp = $err.Exception.Response
    if ($resp) { $sr = New-Object IO.StreamReader($resp.GetResponseStream()); $t = $sr.ReadToEnd(); if ($t) { return $t } }
  } catch { }
  return $msg
}
function Cf {
  param([string]$Method, [string]$Path, $Body = $null, [switch]$AllowFail)
  $p = @{ Method = $Method; Uri = "$CfBase$Path"; Headers = @{ Authorization = "Bearer $($script:CfToken)" }; ContentType = 'application/json'; ErrorAction = 'Stop' }
  if ($null -ne $Body) { $p['Body'] = (ConvertTo-Json -InputObject $Body -Depth 12 -Compress) }
  try {
    $r = Invoke-RestMethod @p
    if ($r.PSObject.Properties.Name -contains 'success' -and -not $r.success) { throw ("Cloudflare: " + (($r.errors | ForEach-Object { "$($_.code) $($_.message)" }) -join '; ')) }
    return $r.result
  } catch {
    if ($AllowFail) { return $null }
    throw ("$Method $Path -> " + (Read-ApiError $_))
  }
}
function Resend {
  param([string]$Method, [string]$Path, $Body = $null, [switch]$AllowFail)
  $p = @{ Method = $Method; Uri = "$ResendBase$Path"; Headers = @{ Authorization = "Bearer $($script:ResendKey)" }; ContentType = 'application/json'; ErrorAction = 'Stop' }
  if ($null -ne $Body) { $p['Body'] = (ConvertTo-Json -InputObject $Body -Depth 8 -Compress) }
  try { return Invoke-RestMethod @p } catch { if ($AllowFail) { return $null }; throw ("Resend $Method $Path -> " + (Read-ApiError $_)) }
}
function Get-ZoneId {
  $accountId = Get-State 'accountId'
  $script:ZoneErr = ''
  try { $z = @(Cf 'GET' "/zones?name=$Domain&account.id=$accountId") } catch { $script:ZoneErr = "$_"; return $null }
  if ($z.Count -gt 0) { return $z[0] }
  return $null
}

# ------------------------------------------------------------------ transcript
if (-not $Plan) {
  try { New-Item -ItemType Directory -Force -Path $LogDir | Out-Null; Start-Transcript -Path (Join-Path $LogDir ("go-live-{0:yyyyMMdd-HHmmss}.log" -f (Get-Date))) | Out-Null } catch { }
}

function Should-Run([string]$phase) {
  if ($Only) { return (@($Only -split '[,; ]+' | Where-Object { $_ }) -contains $phase) }
  if ($From) {
    $iFrom = [array]::IndexOf($Phases, $From); $i = [array]::IndexOf($Phases, $phase)
    if ($iFrom -lt 0) { Stop-GoLive "Unknown phase '$From'." ("Use one of: " + ($Phases -join ', ')) }
    return ($i -ge $iFrom)
  }
  return -not (Is-Done $phase)
}
function Skip-Note([string]$phase) { Write-Host ("  (phase '{0}' already done - skipping. Use -Force or -From {0} to redo it.)" -f $phase) -ForegroundColor DarkGray }

# ================================================================== PHASES
function Phase-Preflight {
  Write-Phase 1 'Preflight: tools on this computer'
  if ($env:OS -ne 'Windows_NT') { Write-Warn2 'This is not Windows. The installer steps (winget) are skipped; install Node 20+, Git and GitHub CLI yourself.' }
  $need = @(
    @{ exe = 'node'; id = 'OpenJS.NodeJS.LTS'; name = 'Node.js 20 or newer' },
    @{ exe = 'git';  id = 'Git.Git';           name = 'Git' },
    @{ exe = 'gh';   id = 'GitHub.cli';        name = 'GitHub CLI' }
  )
  foreach ($t in $need) {
    if (Have $t.exe) { Write-Ok "$($t.name) found"; continue }
    if ($Plan) { Write-PlanLine "install $($t.name) with winget ($($t.id))"; continue }
    if ($env:OS -ne 'Windows_NT' -or -not (Have 'winget')) { Stop-GoLive "$($t.name) is not installed and winget is not available." "Install $($t.name) from its website, then run GO-LIVE.bat again." }
    Write-Info "Installing $($t.name) (a Windows permission prompt may appear)..."
    $r = Invoke-Native 'winget' @('install','--id',$t.id,'-e','--silent','--accept-package-agreements','--accept-source-agreements')
    Refresh-Path
    if (-not (Have $t.exe)) { Stop-GoLive "$($t.name) was installed but this window cannot see it yet." 'Close this window and double-click GO-LIVE.bat again.' }
    Write-Ok "$($t.name) installed"
  }
  if (Have 'node') {
    $v = (Invoke-Native 'node' @('--version') -Quiet).Out.Trim()
    $major = 0
    if ($v -match 'v(\d+)\.') { $major = [int]$Matches[1] }
    if ($major -lt 20) { Stop-GoLive "Node $v is too old (20 or newer is needed)." 'Install the current LTS from nodejs.org, then run GO-LIVE.bat again.' }
    Write-Ok "Node $v"
  }
  # git identity (repo-local, only if missing)
  if ((Have 'git') -and -not $Plan) {
    $gitReady = Test-Path -LiteralPath (Join-Path $Root '.git')
    if (-not $gitReady) { Write-Info 'No git repository here yet: creating one.'; Must 'git init' (Invoke-Native 'git' @('init','-b','main')) }
    $n = (Invoke-Native 'git' @('config','user.name') -Quiet).Out.Trim(); $e = (Invoke-Native 'git' @('config','user.email') -Quiet).Out.Trim()
    if (-not $n) { [void](Invoke-Native 'git' @('config','user.name', (Ask 'Name for git commits' 'Fritz F. Suarez')) -Quiet) }
    if (-not $e) { [void](Invoke-Native 'git' @('config','user.email', (Ask 'Email for git commits' $ForwardTo)) -Quiet) }
    [void](Invoke-Native 'git' @('config','core.autocrlf','false') -Quiet)
    [void](Invoke-Native 'git' @('branch','-M','main') -Quiet)
  }
  # keep logs, state and secrets-bearing files out of git
  $gi = Join-Path $Root '.gitignore'
  if ((Test-Path -LiteralPath $gi) -and -not $Plan) {
    $txt = Get-Content -LiteralPath $gi -Raw
    $add = @()
    foreach ($line in @('go-live-logs/', '.go-live-state.json', 'go-live.config.json', 'wrangler.toml.bak')) { if ($txt -notmatch [regex]::Escape($line)) { $add += $line } }
    if ($add.Count) { Add-Content -LiteralPath $gi -Value ("`n# go-live helper (local only)`n" + ($add -join "`n")) -Encoding ASCII }
  }
  Mark-Done 'preflight'
}

function Sync-SelfScript {
  # GO-LIVE.bat carries the newest copy of this program. If go-live\go-live.ps1 in the folder is older (only the .bat was
  # replaced), the drift test would fail for a harmless reason, so bring the folder copy up to date first.
  $self = $env:GOLIVE_SELF
  if (-not $self -or $self -notmatch '\.bat$' -or -not (Test-Path -LiteralPath $self)) { return }
  try {
    $raw = [IO.File]::ReadAllText($self)
    $m = $raw.IndexOf('::PS' + '-BEGIN')
    if ($m -lt 0) { return }
    $body = $raw.Substring($m + 10).TrimStart("`r", "`n").Replace("`r`n", "`n")
    $syncTarget = Join-Path $Root 'go-live\go-live.ps1'
    $have = ''
    if (Test-Path -LiteralPath $syncTarget) { $have = ([IO.File]::ReadAllText($syncTarget)).Replace("`r`n", "`n") }
    if ($have -ne $body) {
      New-Item -ItemType Directory -Force -Path (Split-Path -Parent $syncTarget) | Out-Null
      [IO.File]::WriteAllText($syncTarget, $body, (New-Object Text.ASCIIEncoding))
      Write-Info 'Updated go-live\go-live.ps1 to match this GO-LIVE.bat (the folder copy was older).'
    }
  } catch { Write-Warn2 "Could not compare go-live.ps1 with this file: $($_.Exception.Message)" }
  # The launcher also carries the newest Cloudflare setup script, so replacing only the .bat is enough to get its fixes.
  try {
    $mj = $raw.IndexOf('::MJS' + '-BEGIN'); $mz = $raw.IndexOf('::MJS' + '-END')
    if ($mj -ge 0 -and $mz -gt $mj) {
      $mjsBody = $raw.Substring($mj + 11, $mz - $mj - 11).TrimStart("`r", "`n").Replace("`r`n", "`n")
      $mjsTarget = Join-Path $Root 'scripts\cloudflare-bootstrap.mjs'
      $mjsHave = ''
      if (Test-Path -LiteralPath $mjsTarget) { $mjsHave = ([IO.File]::ReadAllText($mjsTarget)).Replace("`r`n", "`n") }
      if ($mjsHave.TrimEnd() -ne $mjsBody.TrimEnd()) {
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $mjsTarget) | Out-Null
        [IO.File]::WriteAllText($mjsTarget, $mjsBody, (New-Object Text.ASCIIEncoding))
        Write-Info 'Updated scripts\cloudflare-bootstrap.mjs to match this launcher (the folder copy was older).'
      }
    }
  } catch { Write-Warn2 "Could not compare cloudflare-bootstrap.mjs with this file: $($_.Exception.Message)" }
}

function Phase-Verify {
  Write-Phase 2 'Verify the build before anything goes public'
  if ($Plan) { Write-PlanLine 'npm ci, typecheck, launch-check, live build, security-check, script and Worker tests'; return }
  Must 'npm ci' (Invoke-Native 'npm' @('ci','--no-audit','--no-fund')) 'Check your internet connection and run GO-LIVE.bat again.'
  Must 'Typecheck' (Invoke-Native 'npm' @('run','typecheck')) 'The project does not compile. Do not publish; send me the error text.'
  [void](Invoke-Native 'node' @('scripts/launch-check.mjs'))
  $old = $env:VITE_SITE_LIVE; $env:VITE_SITE_LIVE = 'true'
  try { Must 'Production build' (Invoke-Native 'npm' @('run','build')) 'Send me the error text above.' } finally { $env:VITE_SITE_LIVE = $old }
  Must 'Security check of the built site' (Invoke-Native 'node' @('scripts/security-check.mjs')) 'A check failed. Do not publish; send me the lines marked FAIL.'
  Sync-SelfScript
  Must 'Script tests' (Invoke-Native 'npm' @('run','test:scripts')) 'Send me the failing lines shown above. If one says the PowerShell inside GO-LIVE.bat differs from go-live.ps1, only GO-LIVE.bat was updated: unzip the latest package over this folder (Replace all) and run it again.'
  Must 'Worker tests' (Invoke-Native 'npm' @('run','test:worker')) 'Send me the error text above.'
  $full = [bool](Cfg 'runFullTests' $false)
  if (-not $Yes -and -not $full) { $full = Confirm-Step 'Also run the full browser test suite? (about 10 minutes, downloads a test browser)' $false }
  if ($full) {
    # The browser tests check a NOT-live build (noindex, design lab on). The build above is the live one, so rebuild that way first.
    # This local dist is only for testing: GitHub Actions makes the real build later.
    $liveVar = $env:VITE_SITE_LIVE
    Remove-Item Env:VITE_SITE_LIVE -ErrorAction SilentlyContinue
    try { Must 'Test build (not-live)' (Invoke-Native 'npm' @('run','build')) 'Send me the error text above.' } finally { if ($liveVar) { $env:VITE_SITE_LIVE = $liveVar } }
    [void](Invoke-Native 'npx' @('playwright','install','chromium'))
    Must 'Browser test suite' (Invoke-Native 'npm' @('run','test:e2e')) 'A browser test failed. Send me the lines marked FAIL.'
  }
  Write-Ok 'Build, security check and tests passed'
  Mark-Done 'verify'
}

function Phase-Inputs {
  Write-Phase 3 'Inputs (public values only; secrets are asked later, when needed)'
  Write-Info 'One value per question. Press Enter to accept the value shown in [brackets].'
  $ownerDef = [string](Get-State 'owner' (Cfg 'owner' 'ffsfssoftwares-official'))
  $repoDef  = [string](Get-State 'repo' (Cfg 'repo' 'tophcomm-systems'))
  $acctDef  = [string](Get-State 'accountId' (Cfg 'cloudflareAccountId' ''))
  $calDef   = [string](Get-State 'calLink' (Cfg 'calLink' ''))
  # repair an earlier shifted answer: a saved link becomes owner + repo, and a saved 32-character id moves to the Account ID question
  $saved = Parse-GitHubRef $ownerDef
  if ($saved) { $ownerDef = $saved.Owner; if ($saved.Repo) { $repoDef = $saved.Repo } } else { $ownerDef = '' }
  if ($acctDef -notmatch $RxAcct -and $calDef -match $RxAcct) { $acctDef = $calDef; $calDef = '' }

  $ref = $null
  while (-not $ref) {
    $raw = Ask 'GitHub owner: the account or organisation name, like ffsfssoftwares-official' $ownerDef
    $ref = Parse-GitHubRef $raw
    if (-not $ref) {
      if ($Yes) { Stop-GoLive "The GitHub owner '$raw' is not valid." 'Fix the owner in go-live.config.json (just the name), then run again.' }
      Write-Bad "'$raw' is not a GitHub account name. Type only the name: letters, numbers and hyphens (a github.com link is also accepted)."
      $ownerDef = ''
    }
  }
  $owner = $ref.Owner
  if ($ref.Repo) { $repoDef = $ref.Repo; Write-Info "Using repository '$($ref.Repo)' from that link." }
  $repo = Ask-Valid 'Repository name (only the name, not the link)' $repoDef $RxRepo 'Letters, numbers, dots, hyphens and underscores only.'
  $acct = Ask-Valid 'Cloudflare Account ID (32 characters; dash.cloudflare.com > Account home > the three dots > Copy account ID)' $acctDef $RxAcct 'It is exactly 32 letters and digits, for example 0123456789abcdef0123456789abcdef.'
  if (-not $Plan -and -not $acct) { Stop-GoLive 'The Cloudflare Account ID is needed.' 'Create the Cloudflare account first (see the runbook, step C1), then run again.' }
  $cal = Ask-Valid 'Cal.com link, like username/event (Enter to skip)' $calDef $RxCal 'Use username/event-name, for example fritz/discovery-call. Leave it empty to skip.' -Optional -Strip '^(https?://)?(www\.)?cal\.com/'
  $ga4 = Ask-Valid 'Google Analytics 4 id, like G-XXXXXXX (Enter to skip)' ([string](Get-State 'ga4Id' (Cfg 'ga4Id' ''))) $RxGa4 'It starts with G- followed by letters and digits. Leave it empty to skip.' -Optional
  $cft = Ask-Valid 'Cloudflare Web Analytics token (Enter to skip)' ([string](Get-State 'cfAnalytics' (Cfg 'cfAnalyticsToken' ''))) $RxCfTok 'Letters and digits only (16 to 64). Leave it empty to skip.' -Optional
  Set-State 'owner' $owner; Set-State 'repo' $repo; Set-State 'accountId' $acct
  Set-State 'calLink' $cal; Set-State 'ga4Id' $ga4; Set-State 'cfAnalytics' $cft
  Write-Ok "Repository: $owner/$repo   Domain: $Domain"
  Mark-Done 'inputs'
}

function Get-GhScopes { return (Invoke-Native 'gh' @('auth','status') -Quiet).Out }
function Phase-GitHub {
  Write-Phase 4 'GitHub: repository, push and Pages'
  $owner = Get-State 'owner'; $repo = Get-State 'repo'; $full = "$owner/$repo"
  if ($Plan) { Write-PlanLine "gh auth login (scope workflow); create public repo $full; push main; enable Pages (GitHub Actions); set variables; enable security features"; return }

  # a stale GH_TOKEN in the environment overrides the saved login and causes "Bad credentials"
  foreach ($n in @('GH_TOKEN','GITHUB_TOKEN')) {
    $val = [Environment]::GetEnvironmentVariable($n)
    if ($val) {
      $t = Invoke-Native 'gh' @('api','user') -Quiet
      if ($t.Code -ne 0) { Write-Warn2 "$n in your environment is not valid. Ignoring it for this run."; Remove-Item "Env:$n" -ErrorAction SilentlyContinue }
    }
  }
  $st = Invoke-Native 'gh' @('auth','status') -Quiet
  if ($st.Code -ne 0) {
    Write-Info 'Signing in to GitHub. A code appears below; your browser opens; paste the code and approve.'
    $c = Invoke-Interactive 'gh' @('auth','login','--hostname','github.com','--git-protocol','https','--web','--scopes','workflow')
    if ($c -ne 0) { Stop-GoLive 'GitHub sign-in did not finish.' 'Run GO-LIVE.bat again and complete the browser step.' }
  } elseif ((Get-GhScopes) -notmatch 'workflow') {
    Write-Info 'Adding the "workflow" permission (needed to push the deploy workflow).'
    $c = Invoke-Interactive 'gh' @('auth','refresh','--hostname','github.com','--scopes','workflow')
    if ($c -ne 0) { Stop-GoLive 'Could not add the workflow permission.' 'Run: gh auth refresh -s workflow   then run GO-LIVE.bat again.' }
  }
  [void](Invoke-Native 'gh' @('auth','setup-git') -Quiet)
  $me = (Invoke-Native 'gh' @('api','user','--jq','.login') -Quiet).Out.Trim()
  Write-Ok "Signed in to GitHub as $me"

  # the owner must exist
  while ((Invoke-Native 'gh' @('api',"users/$owner") -Quiet).Code -ne 0) {
    Write-Bad "GitHub owner '$owner' was not found."
    if ($Yes) { Stop-GoLive "GitHub owner '$owner' does not exist." 'Fix the owner in go-live.config.json (or create the account / organisation), then run again.' }
    $owner = Ask 'Type the correct GitHub user or organisation name' $me
    Set-State 'owner' $owner; $full = "$owner/$repo"
  }

  # commit anything pending (never secrets: .env*, logs and state are git-ignored)
  $dirty = (Invoke-Native 'git' @('status','--porcelain') -Quiet).Out.Trim()
  if ($dirty) {
    Write-Info 'Committing pending local changes.'
    [void](Invoke-Native 'git' @('add','-A') -Quiet)
    Must 'git commit' (Invoke-Native 'git' @('commit','-m','Go-live preparation')) 'Check git user.name and user.email.'
  }

  $exists = ((Invoke-Native 'gh' @('repo','view',$full) -Quiet).Code -eq 0)
  if (-not $exists) {
    Write-Info "Creating the public repository $full (free GitHub Pages needs a public repo; secrets are never in it)."
    $r = Invoke-Native 'gh' @('repo','create',$full,'--public','--description','Tophcomm Systems and FS Softwares website')
    Must 'Repository creation' $r "Sign in as an owner of '$owner' (organisation owners only), approve any SAML/SSO prompt in the browser, then run again."
  } else {
    Write-Ok "Repository $full already exists"
    # free GitHub Pages needs a public repository
    $vis = (Invoke-Native 'gh' @('repo','view',$full,'--json','visibility','--jq','.visibility') -Quiet).Out.Trim()
    if ($vis -eq 'PRIVATE') {
      Write-Warn2 "Repository $full is private. Free GitHub Pages needs it public (nothing secret is ever in it)."
      if ($Yes) { Stop-GoLive "Repository $full is private." 'Make it public (Settings > General > Danger zone > Change visibility), then run again.' }
      if (-not (Confirm-Step "Make $full public now?" $false)) { Stop-GoLive 'The repository stays private, so free Pages cannot publish it.' 'Make it public, or choose another repository name (GO-LIVE.bat -From inputs).' }
      Must 'Making the repository public' (Invoke-Native 'gh' @('repo','edit',$full,'--visibility','public','--accept-visibility-change-consequences')) 'Change it by hand: repository Settings > General > Danger zone > Change visibility.'
    }
  }
  $url = "https://github.com/$full.git"
  $remote = (Invoke-Native 'git' @('remote','get-url','origin') -Quiet)
  if ($remote.Code -ne 0) { [void](Invoke-Native 'git' @('remote','add','origin',$url) -Quiet) }
  elseif ($remote.Out.Trim() -ne $url) { [void](Invoke-Native 'git' @('remote','set-url','origin',$url) -Quiet) }

  # variables first, so the first build already has them
  Set-GhVariables $full
  # an existing repository may already hold a different main branch: never overwrite it silently
  $pushArgs = @('push','-u','origin','main')
  $rm = Invoke-Native 'git' @('ls-remote','--heads','origin','main') -Quiet
  if ($rm.Code -eq 0 -and $rm.Out.Trim()) {
    [void](Invoke-Native 'git' @('fetch','origin','main') -Quiet)
    $anc = Invoke-Native 'git' @('merge-base','--is-ancestor','origin/main','HEAD') -Quiet
    if ($anc.Code -ne 0) {
      Write-Warn2 "Repository $full already has a main branch with different content."
      if ($Yes) { Stop-GoLive "Repository $full already has different content on main." 'Empty that repository, or choose another name (GO-LIVE.bat -From inputs).' }
      if (-not (Confirm-Step 'Keep the old content on a backup branch and replace main with this project?' $false)) { Stop-GoLive 'The existing repository was left untouched.' 'Choose another repository name (GO-LIVE.bat -From inputs), or empty that repository first.' }
      $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
      Must 'Saving the old main to a backup branch' (Invoke-Native 'git' @('push','origin',"origin/main:refs/heads/backup-before-go-live-$stamp")) 'Nothing was overwritten.'
      Write-Ok "Old content kept on branch backup-before-go-live-$stamp"
      $pushArgs = @('push','-u','--force-with-lease','origin','main')
    }
  }
  Must 'git push' (Invoke-Native 'git' $pushArgs) 'If it says the workflow scope is missing run: gh auth refresh -s workflow'

  Write-Ok 'Code pushed'

  # Pages source = GitHub Actions
  $pg = Invoke-Native 'gh' @('api','-X','POST',"repos/$full/pages",'-f','build_type=workflow') -Quiet
  if ($pg.Code -ne 0) { [void](Invoke-Native 'gh' @('api','-X','PUT',"repos/$full/pages",'-f','build_type=workflow') -Quiet) }
  $chk = Invoke-Native 'gh' @('api',"repos/$full/pages",'--jq','.build_type') -Quiet
  if ($chk.Out.Trim() -ne 'workflow') { Write-Warn2 'Could not confirm the Pages source. Set it by hand: repository Settings > Pages > Source = GitHub Actions.' } else { Write-Ok 'Pages source is GitHub Actions' }

  # best-effort free security features
  [void](Invoke-Native 'gh' @('api','-X','PUT',"repos/$full/vulnerability-alerts") -Quiet)
  [void](Invoke-Native 'gh' @('api','-X','PUT',"repos/$full/automated-security-fixes") -Quiet)
  $sec = '{"security_and_analysis":{"secret_scanning":{"status":"enabled"},"secret_scanning_push_protection":{"status":"enabled"}}}'
  $sr = Invoke-Native 'gh' @('api','-X','PATCH',"repos/$full",'--input','-') -Quiet -StdIn $sec
  if ($sr.Code -eq 0) { Write-Ok 'Secret scanning, push protection and Dependabot alerts enabled' } else { Write-Warn2 'Could not enable secret scanning automatically. Turn it on: repository Settings > Code security.' }
  Mark-Done 'github'
}

function Set-GhVariables([string]$full) {
  $vars = [ordered]@{ VITE_FORMS_ENDPOINT = $FormsBase; VITE_SITE_LIVE = 'true' }
  if (Get-State 'turnstileSiteKey') { $vars['VITE_TURNSTILE_SITE_KEY'] = Get-State 'turnstileSiteKey' }
  if (Get-State 'calLink')     { $vars['VITE_CAL_LINK'] = Get-State 'calLink' }
  if (Get-State 'ga4Id')       { $vars['VITE_GA4_ID'] = Get-State 'ga4Id' }
  if (Get-State 'cfAnalytics') { $vars['VITE_CF_ANALYTICS_TOKEN'] = Get-State 'cfAnalytics' }
  foreach ($k in $vars.Keys) {
    $r = Invoke-Native 'gh' @('variable','set',$k,'--repo',$full,'--body',[string]$vars[$k]) -Quiet
    if ($r.Code -ne 0) { Stop-GoLive "Could not set the GitHub variable $k." 'Check you are an admin of the repository, then run again.' }
  }
  Write-Ok ("GitHub variables set: " + ($vars.Keys -join ', '))
}

function Test-CfToken([string]$accountId) {
  # a token made under My Profile verifies at /user/tokens/verify; one made under Manage Account verifies per account
  $err = ''
  foreach ($path in @('/user/tokens/verify', "/accounts/$accountId/tokens/verify")) {
    try { $r = Cf 'GET' $path; if ($r -and $r.status -eq 'active') { $script:CfTokenId = "$($r.id)"; return [pscustomobject]@{ ok = $true; err = '' } } } catch { $err = "$_" }
  }
  return [pscustomobject]@{ ok = $false; err = $err }
}
function Ensure-CfToken([switch]$Soft) {
  # Asks ONCE (hidden), tidies the paste, checks it with Cloudflare, keeps it in memory for every later phase.
  if ($script:CfToken) { return $true }
  $accountId = Get-State 'accountId'
  for ($try = 1; $try -le 3; $try++) {
    $raw = Ask-Secret 'Cloudflare API token' 'GOLIVE_CF_TOKEN'
    $tok = ("$raw").Trim().Trim('"').Trim([char]39) -replace '^Bearer\s+', '' -replace '\s', ''
    $tok = Remove-DoublePaste $tok
    if (-not $tok) {
      if ($Soft) { return $false }
      Stop-GoLive 'A Cloudflare API token is needed for the next steps.' 'Run GO-LIVE.bat again and paste it (My Profile > API Tokens; press Roll on the token for a new value).'
    }
    if ($tok.Length -lt 30 -or $tok -notmatch '^[A-Za-z0-9_-]+$') { Write-Bad "What was pasted is $($tok.Length) characters. A Cloudflare API token is 40 or more characters of letters, digits, - and _."; continue }
    $script:CfToken = $tok
    $t = Test-CfToken $accountId
    if ($t.ok) { Write-Ok 'Cloudflare token accepted'; return $true }
    Write-Bad "Cloudflare did not accept that token ($($tok.Length) characters). Cloudflare said: $($t.err)"
    $script:CfToken = ''
  }
  if ($Soft) { return $false }
  Stop-GoLive 'Cloudflare did not accept the API token.' 'Open My Profile > API Tokens > your token > Roll, copy the new value straight away, and run GO-LIVE.bat again.'
}
function Open-Page([string]$url) {
  # Opens a public page in the default browser. A failure only means the person opens it by hand.
  if ($Yes -or $env:GOLIVE_NO_BROWSER) { return }
  try { Start-Process $url } catch { Write-Info "Open this page yourself: $url" }
}
function Remove-DoublePaste([string]$v) {
  # In a console, Ctrl+V and a right-click both paste, so a secret is often pasted twice in a row. If the text is the same
  # string repeated, keep one copy. A real key is never two identical halves.
  if ($v.Length -ge 20 -and ($v.Length % 2) -eq 0) {
    $h = $v.Substring(0, $v.Length / 2)
    if ($v.Substring($h.Length) -ceq $h) { Write-Info 'It looks like the key was pasted twice in a row. Using one copy.'; return $h }
  }
  return $v
}
function Get-TextHash([string]$t) {
  # Fingerprint used only to notice that the same text was pasted again. The text itself is never shown or kept.
  $sha = [Security.Cryptography.SHA256]::Create()
  return [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($t)))
}
function Test-ResendKeyLive([string]$k) {
  # Asks Resend whether the key works: ok | invalid | restricted (send-only key) | unknown (could not reach Resend)
  try {
    [void](Invoke-RestMethod -Method GET -Uri "$ResendBase/domains" -Headers @{ Authorization = "Bearer $k" } -ErrorAction Stop)
    return 'ok'
  } catch {
    $t = Read-ApiError $_
    if ($t -match 'restricted') { return 'restricted' }
    if ($t -match '401' -or $t -match 'invalid') { return 'invalid' }
    return 'unknown'
  }
}
function Ensure-ResendKey {
  # Asks ONCE. Enter skips it (then neither the email phase nor the Worker phase asks again in this run).
  # With -Required (the form fix) a key is mandatory: Enter does not skip, and three bad tries stop the run.
  param([switch]$Required)
  if ($script:ResendKey) { return }
  if ($script:ResendSkipped -and -not $Required) { return }
  $script:ResendSkipped = $false
  $prevHash = ''
  for ($try = 1; $try -le 3; $try++) {
    if ($try -eq 1) { Write-Info 'Resend keys are shown only once. If you no longer have yours, create a new one now (the Resend page opens): API Keys > Create API Key > Full access.'; Open-Page 'https://resend.com/api-keys' }
    $raw = Ask-Secret 'Resend API key (starts with re_)' 'GOLIVE_RESEND_KEY'
    $k = ("$raw").Trim().Trim('"').Trim([char]39) -replace '\s', ''
    $k = Remove-DoublePaste $k
    if (-not $k) {
      if (-not $Required) { $script:ResendSkipped = $true; return }
      Write-Bad 'This fix needs the Resend key. Create one at resend.com > API Keys > Create API Key > Full access, copy it, and paste it here.'
      continue
    }
    if ($k -match '^re_[A-Za-z0-9_]{16,}$') {
      $live = Test-ResendKeyLive $k
      if ($live -eq 'invalid') {
        $h = Get-TextHash $k
        if ($h -eq $prevHash) {
          Write-Bad 'That is the very same key as the last try, and Resend rejected it. Your clipboard still holds the OLD key.'
        } else {
          Write-Bad "Resend says this key is invalid ($($k.Length) characters pasted). The usual reasons: the key was deleted or rolled in Resend, it was copied incompletely, or it belongs to a different Resend team."
        }
        $prevHash = $h
        Write-Host '     The fix: make a NEW key in Resend (API Keys > Create API Key > Full access > Add), click the copy icon beside the new key, then come back here.' -ForegroundColor Yellow
        Open-Page 'https://resend.com/api-keys'
        if ($try -lt 3 -and -not $Yes) { [void](Read-Hidden '  When the NEW key is copied, press Enter here to paste it') }
        continue
      }
      if ($live -eq 'restricted') {
        if ($Required) { Write-Bad 'This key can only send email. The fix has to add and check the domain, so it needs a Full access key. Create one and paste it.'; continue }
        Write-Warn2 'This key can only send email, so it cannot add the domain. Add the domain in the Resend dashboard yourself (runbook step E2).'
      }
      if ($live -eq 'unknown') { Write-Warn2 'Could not check the key with Resend right now; continuing without that check.' }
      $script:ResendKey = $k; Write-Ok $(if ($live -eq 'ok') { 'Resend key accepted and checked with Resend' } else { 'Resend key accepted' }); return
    }
    Write-Bad "That is not a Resend key ($($k.Length) characters). Resend keys start with re_ . (A Cloudflare token or an Account ID does not belong here.)"
    Write-Host '     Paste with ONE method only: either Ctrl+V or a right-click, not both.' -ForegroundColor Yellow
  }
  if ($Required) { Stop-GoLive 'No valid Resend key was entered.' 'Create the key at resend.com > API Keys > Create API Key > Full access, then run FIX-FORM.bat again.' }
  $script:ResendSkipped = $true
}
function Get-TurnstileSecret {
  # Rotates the Turnstile widget secret through the API and returns the new one, in memory only (never printed).
  # The previous secret stays valid for two hours, so nothing breaks if a later step has to be repeated.
  $acct = Get-State 'accountId'; $site = Get-State 'turnstileSiteKey'
  if (-not $acct -or -not $site) { return '' }
  if (-not $script:CfToken) { if ($Yes) { return '' }; if (-not (Ensure-CfToken -Soft)) { return '' } }
  $r = Cf 'POST' "/accounts/$acct/challenges/widgets/$site/rotate_secret" @{ invalidate_immediately = $false } -AllowFail
  if ($r -and $r.secret) { return "$($r.secret)" }
  return ''
}
function Test-CfPermissions([string]$zoneId, [string]$accountId) {
  # Read-only probes, one per permission the setup needs, so a missing one is named BEFORE the bootstrap fails halfway.
  # Advisory: an answer that is not clearly "no permission" is reported as unchecked, never as missing.
  $checks = @(
    @{ n = 'Zone > DNS > Edit';                          p = "/zones/$zoneId/dns_records?per_page=1" },
    @{ n = 'Zone > Zone Settings > Edit';                p = "/zones/$zoneId/settings/ssl" },
    @{ n = 'Zone > DNSSEC > Edit';                       p = "/zones/$zoneId/dnssec" },
    @{ n = 'Zone > Email Routing Rules > Edit';          p = "/zones/$zoneId/email/routing/rules?per_page=1" },
    @{ n = 'Zone > Transform Rules > Edit';              p = "/zones/$zoneId/rulesets/phases/http_response_headers_transform/entrypoint"; ok404 = $true },
    @{ n = 'Account > Workers KV Storage > Edit';        p = "/accounts/$accountId/storage/kv/namespaces?per_page=1" },
    @{ n = 'Account > Turnstile > Edit';                 p = "/accounts/$accountId/challenges/widgets?per_page=1" },
    @{ n = 'Account > Access: Apps and Policies > Edit'; p = "/accounts/$accountId/access/apps?per_page=1" },
    @{ n = 'Account > Email Routing Addresses > Edit';   p = "/accounts/$accountId/email/routing/addresses?per_page=1" }
  )
  $script:CfMissing = @()
  Write-Info 'Checking what this token is allowed to do:'
  foreach ($c in $checks) {
    $probeState = 'ok'
    try { [void](Cf 'GET' $c.p) } catch {
      $m = "$_"
      if ($c.ok404 -and $m -match '404|not found|could not find') { $probeState = 'ok' }
      elseif ($m -match '10000|Authentication|403|Forbidden|not authorized|Unauthorized|permission') { $probeState = 'missing' }
      else { $probeState = 'unchecked' }
    }
    if ($probeState -eq 'ok') { Write-Host ("     ok         " + $c.n) -ForegroundColor Green }
    elseif ($probeState -eq 'missing') { Write-Host ("     MISSING    " + $c.n) -ForegroundColor Red; $script:CfMissing += $c.n }
    else { Write-Host ("     unchecked  " + $c.n) -ForegroundColor Yellow }
  }
}
function New-CfWorkToken([string]$accountId) {
  # EASY WAY: the person pastes a helper token that can only create tokens (template "Create Additional Tokens").
  # This builds the exact working token from Cloudflare's own permission list, so no row can be picked wrongly.
  Write-Info 'This token cannot do everything yet. Checking whether it can create the exact token needed...'
  $groups = @()
  try { $groups = @(Cf 'GET' '/user/tokens/permission_groups') } catch { Write-Info 'It cannot create tokens, so the missing permissions have to be added by hand.'; return $false }
  if ($groups.Count -eq 0) { return $false }
  $need = @(
    @{ n = 'Zone Read';                       scope = 'zone';    rx = '^Zone Read$' },
    @{ n = 'Zone Settings Edit';              scope = 'zone';    rx = '^Zone Settings (Write|Edit)$' },
    @{ n = 'DNS Edit';                        scope = 'zone';    rx = '^DNS (Write|Edit)$' },
    @{ n = 'DNSSEC Edit';                     scope = 'zone';    rx = '^DNSSEC (Write|Edit)$' },
    @{ n = 'Email Routing Rules Edit';        scope = 'zone';    rx = '^Email Routing Rules (Write|Edit)$' },
    @{ n = 'Transform Rules Edit';            scope = 'zone';    rx = '^(Zone )?Transform Rules (Write|Edit)$' },
    @{ n = 'Workers KV Storage Edit';         scope = 'account'; rx = '^Workers KV Storage (Write|Edit)$' },
    @{ n = 'Turnstile Edit';                  scope = 'account'; rx = '^(Account )?Turnstile( Sites)? (Write|Edit)$' },
    @{ n = 'Access: Apps and Policies Edit'; scope = 'account'; rx = '^Access: Apps and Policies (Write|Edit)$' },
    @{ n = 'Access: Organizations Read';      scope = 'account'; rx = '^Access: Organizations, Identity Providers, and Groups Read$' },
    @{ n = 'Email Routing Addresses Edit';    scope = 'account'; rx = '^Email Routing Addresses? (Write|Edit)$' }
  )
  $zoneIds = @(); $acctIds = @(); $lost = @()
  foreach ($x in $need) {
    $hit = $null
    foreach ($g in $groups) {
      if ($g.name -notmatch $x.rx) { continue }
      $isZone = ((@($g.scopes) -join ' ') -match 'account\.zone')
      if ($x.scope -eq 'zone' -and $isZone) { $hit = $g; break }
      if ($x.scope -eq 'account' -and -not $isZone) { $hit = $g; break }
    }
    if ($hit) {
      if ($x.scope -eq 'zone') { $zoneIds += $hit.id } else { $acctIds += $hit.id }
      Write-Host ("     found      " + $hit.name) -ForegroundColor Green
    } else { $lost += $x.n; Write-Host ("     NOT FOUND  " + $x.n) -ForegroundColor Red }
  }
  if ($lost.Count -gt 0) { Write-Warn2 'Cloudflare names some permissions differently than expected, so they cannot be matched automatically.'; return $false }
  $policies = @(
    @{ effect = 'allow'; resources = @{ 'com.cloudflare.api.account.zone.*' = '*' }; permission_groups = @($zoneIds | ForEach-Object { @{ id = $_ } }) },
    @{ effect = 'allow'; resources = @{ "com.cloudflare.api.account.$accountId" = '*' }; permission_groups = @($acctIds | ForEach-Object { @{ id = $_ } }) }
  )
  $exp = (Get-Date).ToUniversalTime().AddDays(14).ToString('yyyy-MM-ddTHH:mm:ssZ')
  $new = $null
  try { $new = Cf 'POST' '/user/tokens' @{ name = 'tophcomm go-live (auto, expires in 14 days)'; policies = $policies; expires_on = $exp } } catch { Write-Bad "Cloudflare refused to create the token: $_"; return $false }
  if (-not $new -or -not $new.value) { Write-Bad 'Cloudflare did not return a token.'; return $false }
  $helper = $script:CfToken; $helperId = $script:CfTokenId
  $script:CfToken = "$($new.value)"
  Write-Ok 'Created the working token: only the permissions this setup needs, expires in 14 days. It is held in memory only.'
  Start-Sleep -Seconds 6
  $t = Test-CfToken $accountId
  if (-not $t.ok) { Write-Warn2 'The new token was not accepted yet. Waiting a few seconds.'; Start-Sleep -Seconds 10 }
  if ($helperId -and -not $Yes) {
    if (Confirm-Step 'Delete the helper token you pasted? It is no longer needed (recommended)' $true) {
      $keep = $script:CfToken; $script:CfToken = $helper
      $d = Cf 'DELETE' "/user/tokens/$helperId" -AllowFail
      $script:CfToken = $keep
      if ($null -ne $d) { Write-Ok 'Helper token deleted' } else { Write-Info 'Could not delete it from here. Delete it in Cloudflare: My Profile > API Tokens.' }
    }
  }
  $helper = $null
  return $true
}
function Phase-Cloudflare {
  Write-Phase 5 'Cloudflare: zone, DNS, email routing, KV, Turnstile, Access'
  if ($Plan) { Write-PlanLine 'check token, find or create the zone, wait for Active, run cloudflare-bootstrap (plan, then apply with --write-wrangler)'; return }
  $accountId = Get-State 'accountId'
  $tries = 0
  while ($true) {
    if (-not $script:CfToken) {
      if (-not $Yes -and $tries -eq 0 -and -not [Environment]::GetEnvironmentVariable('GOLIVE_CF_TOKEN')) {
        Write-Host ''
        Write-Host '  You need a Cloudflare API TOKEN: a long value (40+ characters) that Cloudflare shows ONCE after you create it.' -ForegroundColor Yellow
        Write-Host '  Opening the token page in your browser now.' -ForegroundColor Yellow
        Write-Host ''
        Write-Host '  EASY WAY (recommended, one click, no permission rows to pick):' -ForegroundColor Cyan
        Write-Host '    1. Find the template "Create Additional Tokens" and click Use template.' -ForegroundColor White
        Write-Host '    2. Continue to summary > Create Token > COPY the long value shown, then paste it below.' -ForegroundColor White
        Write-Host '    This window then builds the exact token it needs, with only the right permissions and an expiry of 14 days.' -ForegroundColor White
        Write-Host ''
        Write-Host '  MANUAL WAY (only if you cannot find that template): Create Custom Token, name tophcomm go-live, then add one row each (Scope > Item > Access):' -ForegroundColor Gray
        foreach ($row in @('Zone > Zone > Read','Zone > Zone Settings > Edit','Zone > DNS > Edit','Zone > DNSSEC > Edit','Zone > Email Routing Rules > Edit','Zone > Transform Rules > Edit','Account > Workers KV Storage > Edit','Account > Turnstile > Edit','Account > Access: Apps and Policies > Edit','Account > Access: Organizations, Identity Providers, and Groups > Read','Account > Email Routing Addresses > Edit')) { Write-Host "         $row" -ForegroundColor Gray }
        Write-Host '    Account Resources: Include > your account.  Zone Resources: Include > tophcomm.systems (or All zones).' -ForegroundColor Gray
        try { Start-Process 'https://dash.cloudflare.com/profile/api-tokens' } catch { Write-Info 'Open https://dash.cloudflare.com/profile/api-tokens yourself.' }
      } else {
        Write-Info 'Paste the API token (runbook step C3). It is held in memory only.'
      }
      $script:CfToken = Ask-Secret 'Cloudflare API token' 'GOLIVE_CF_TOKEN'
    }
    if (-not $script:CfToken) { Stop-GoLive 'A Cloudflare API token is needed.' 'See runbook step C3 for the exact permissions, then run again.' }
    # tidy what a paste can bring along: spaces, line breaks, quotes, a leading "Bearer "
    $tok = ("$($script:CfToken)").Trim().Trim('"').Trim([char]39) -replace '^Bearer\s+', '' -replace '\s', ''
    $script:CfToken = $tok
    $len = $tok.Length
    $problem = ''
    if ($len -lt 30 -or $tok -notmatch '^[A-Za-z0-9_-]+$') {
      $problem = "What was pasted is $len characters. A Cloudflare API token is 40 or more characters of letters, digits, - and _. It is shown once, right after you press Create Token."
    } else {
      $t = Test-CfToken $accountId
      if ($t.ok) { break }
      $problem = "Cloudflare did not accept that token ($len characters). Cloudflare said: $($t.err)"
    }
    Write-Bad $problem
    Write-Info 'Common mix-ups: the Account ID (32 characters), the Zone ID, or the token name. Only the token itself works.'
    $script:CfToken = ''
    $tries++
    if ($Yes -or $tries -ge 3) { Stop-GoLive 'Cloudflare did not accept the API token.' 'Create a new token with the permissions in runbook step C3, copy it straight after Create Token, and run again.' }
    Write-Info "Try again ($tries of 3 used)."
  }
  Write-Ok 'Cloudflare token accepted'

  $zone = Get-ZoneId
  if (-not $zone -and $script:ZoneErr) {
    # a helper token (or any token without zone access) cannot see zones, so try the easy path before anything else
    if (New-CfWorkToken $accountId) { $zone = Get-ZoneId }
  }
  if (-not $zone) {
    Write-Info "The site $Domain is not in this Cloudflare account yet. Trying to add it."
    $zone = Cf 'POST' '/zones' @{ name = $Domain; account = @{ id = $accountId }; type = 'full' } -AllowFail
    if ($zone) { Write-Ok "Added $Domain to Cloudflare" }
    if (-not $zone) {
      Write-Host ''
      Write-Host "  MANUAL STEP (Cloudflare, about 1 minute): add the site yourself." -ForegroundColor Yellow
      Write-Host '    1. Open https://dash.cloudflare.com  >  Add a domain (or Onboard a domain)' -ForegroundColor White
      Write-Host "    2. Enter $Domain  >  Continue  >  choose the FREE plan  >  Continue" -ForegroundColor White
      Write-Host '    3. Cloudflare shows two nameservers. This window will show them again in the next step.' -ForegroundColor White
      Write-Host '    4. Come back here and press Enter.' -ForegroundColor White
      try { Start-Process 'https://dash.cloudflare.com' } catch { }
      while (-not $zone) {
        if ($Yes) { Stop-GoLive "$Domain is not in this Cloudflare account." "Add the site in Cloudflare (Add a domain, Free plan), then run again." }
        $a = Read-Hidden '  Press Enter once the site is added (or type Q to stop and resume later)'
        if ($a -and $a.Trim().ToLower().StartsWith('q')) { Stop-GoLive "Waiting for $Domain to be added in Cloudflare." 'Add the site, then run GO-LIVE.bat again.' }
        $zone = Get-ZoneId
        if (-not $zone) {
          Write-Bad "This token still cannot see $Domain in account $accountId."
          if ($script:ZoneErr) { Write-Info "Cloudflare said: $($script:ZoneErr)" }
          Write-Info 'Check that the site was added to THIS account, and that the token Zone Resources are "All zones" (or include this zone). If the token was limited to another zone, create a new one.'
        }
      }
    }
  }
  Set-State 'zoneId' $zone.id
  if ($zone.status -ne 'active') {
    $ns = @($zone.name_servers) -join '  and  '
    Write-Host ''
    Write-Host "  MANUAL STEP (Namecheap): set the nameservers for $Domain to:" -ForegroundColor Yellow
    Write-Host "     $ns" -ForegroundColor Yellow
    Write-Info 'Namecheap > Domain List > Manage > Nameservers > Custom DNS > paste both > tick to save.'
    $limit = [int](Cfg 'zoneWaitMinutes' 60); $waited = 0
    while ($true) {
      $zone = Get-ZoneId
      if ($zone.status -eq 'active') { break }
      if ($Yes) { if ($waited -ge $limit) { Stop-GoLive "The zone is still '$($zone.status)'." 'Finish the Namecheap nameserver change, then run again.' }; Start-Sleep -Seconds 30; $waited += 0.5; continue }
      $a = Read-Hidden "  Zone status is '$($zone.status)'. Press Enter to check again, or type Q to stop and resume later"
      if ($a -and $a.Trim().ToLower().StartsWith('q')) { Stop-GoLive 'Waiting for the nameserver change.' 'Once Cloudflare shows Active, run GO-LIVE.bat again.' }
    }
  }
  Write-Ok "Zone $Domain is active"

  Test-CfPermissions $zone.id $accountId
  if ($script:CfMissing.Count -gt 0) {
    if (New-CfWorkToken $accountId) {
      Test-CfPermissions $zone.id $accountId
      if ($script:CfMissing.Count -gt 0) { Start-Sleep -Seconds 10; Test-CfPermissions $zone.id $accountId }
    }
  }
  if ($script:CfMissing.Count -gt 0) {
    Write-Bad "This token is missing $($script:CfMissing.Count) permission(s) (listed above)."
    Write-Info 'Fix: Cloudflare > My Profile > API Tokens > your token > Edit > add the missing rows, set Zone Resources to All zones, then Continue to summary > Update (or Roll to get the new value) and paste it again.'
    if ($Yes) { Stop-GoLive 'The Cloudflare token is missing permissions.' 'Add them to the token (runbook step C3), then run again.' }
    if (-not (Confirm-Step 'Continue anyway? (the Cloudflare step will probably fail)' $false)) { $script:CfToken = ''; Stop-GoLive 'The Cloudflare token is missing permissions.' 'Add the MISSING rows to the token, then run GO-LIVE.bat again and paste the token.' }
  }

  # Zero Trust (Access protects the console)
  while ($true) {
    $org = Cf 'GET' "/accounts/$accountId/access/organizations" -AllowFail
    if ($org -and $org.auth_domain) { Set-State 'accessTeamDomain' $org.auth_domain; Write-Ok "Zero Trust team: $($org.auth_domain)"; break }
    Write-Warn2 'Zero Trust is not set up on this Cloudflare account.'
    Write-Info 'Open https://one.dash.cloudflare.com , choose a team name, pick the Free plan (a payment card may be asked for verification; Free is $0).'
    if ($Yes) { break }
    $a = Read-Hidden '  Press Enter when done, or type S to skip (the console will say "not set up" until you finish this)'
    if ($a -and $a.Trim().ToLower().StartsWith('s')) { break }
  }

  # the bootstrap script (idempotent)
  $env:CLOUDFLARE_API_TOKEN = $script:CfToken; $env:CLOUDFLARE_ACCOUNT_ID = $accountId
  try {
    Write-Info 'Showing what the bootstrap will change (plan only):'
    Must 'Bootstrap plan' (Invoke-Native 'node' @('scripts/cloudflare-bootstrap.mjs','--plan')) 'Read the error above. Usually a missing token permission (runbook step C3).'
    if (-not (Confirm-Step 'Apply these Cloudflare changes now?' $true)) { Stop-GoLive 'You chose not to apply the Cloudflare changes.' 'Run again when ready.' }
    $r = Invoke-Native 'node' @('scripts/cloudflare-bootstrap.mjs','--write-wrangler')
    Must 'Cloudflare bootstrap' $r 'Read the error above. Usually a missing token permission (runbook step C3).'
  } finally { Remove-Item Env:CLOUDFLARE_API_TOKEN -ErrorAction SilentlyContinue; Remove-Item Env:CLOUDFLARE_ACCOUNT_ID -ErrorAction SilentlyContinue }
  if ($r.Out -match 'KV namespace id\s*:\s*(\S+)')   { Set-State 'kvId' $Matches[1] }
  if ($r.Out -match 'Turnstile SITE key\s*:\s*(\S+)'){ Set-State 'turnstileSiteKey' $Matches[1] }
  if ($r.Out -match 'Access AUD tag\s*:\s*(\S+)')    { Set-State 'accessAud' $Matches[1] }
  if ($r.Out -match 'DNSSEC DS record\s*:\s*(.+?)\s+->') { Set-State 'dnssecDs' $Matches[1].Trim() }
  if ($r.Out -match '(?s)Still needs you:\n(.+)$') { Set-State 'needsYou' ($Matches[1].Trim()) }
  if (-not (Get-State 'kvId') -or (Get-State 'kvId') -like '*not created*') { Stop-GoLive 'The KV namespace id was not returned.' 'Re-run this phase after fixing the error above.' }
  Write-Ok ("KV {0}  Turnstile site key {1}  Access AUD {2}" -f (Get-State 'kvId'), (Get-State 'turnstileSiteKey'), (Get-State 'accessAud'))
  if (Get-State 'dnssecDs') { Write-Host "  MANUAL STEP (Namecheap): add this DS record: Domain > Advanced DNS > DNSSEC:  $(Get-State 'dnssecDs')" -ForegroundColor Yellow }
  Mark-Done 'cloudflare'
}

function Phase-Email {
  Write-Phase 6 'Email sending (Resend) and DMARC'
  if ($Plan) { Write-PlanLine 'add the domain to Resend, create its DNS records in Cloudflare, verify; add a DMARC record'; return }
  if (-not $script:CfToken) { $script:CfToken = Ask-Secret 'Cloudflare API token' 'GOLIVE_CF_TOKEN' }
  if (-not $script:CfToken) { Write-Warn2 'No Cloudflare token: skipping the email DNS records.'; return }
  $zone = Get-ZoneId
  if (-not $zone) { Stop-GoLive 'The zone was not found.' 'Run the cloudflare phase first.' }
  $zid = $zone.id

  # DMARC (monitor only at first; tighten to p=quarantine after two weeks of clean reports)
  $txt = @(Cf 'GET' "/zones/$zid/dns_records?type=TXT&name=_dmarc.$Domain" -AllowFail)
  if ($txt.Count -eq 0 -or -not $txt[0]) {
    [void](Cf 'POST' "/zones/$zid/dns_records" @{ type = 'TXT'; name = "_dmarc.$Domain"; content = "v=DMARC1; p=none; rua=mailto:security@$Domain"; ttl = 3600 } -AllowFail)
    Write-Ok 'DMARC record added (p=none, reports to security@)'
  } else { Write-Ok 'DMARC record already present' }

  if (-not $script:ResendKey -and -not $script:ResendSkipped) {
    Write-Info 'Resend sends the website form emails (runbook step E1). Create a FULL ACCESS key so this script can add the domain; paste it here.'
    Ensure-ResendKey
  }
  if (-not $script:ResendKey) { Write-Warn2 'No Resend key: the website forms will NOT be able to email you until you add one (runbook step E1).'; Mark-Done 'email'; return }

  $dom = $null
  $list = Resend 'GET' '/domains' -AllowFail
  if ($list -and $list.data) { $dom = @($list.data | Where-Object { $_.name -eq $Domain })[0] }
  if (-not $dom) {
    $dom = Resend 'POST' '/domains' @{ name = $Domain } -AllowFail
    if (-not $dom) {
      Write-Warn2 "Resend would not let this key add a domain (it may be a sending-only key). Add $Domain in the Resend dashboard, copy its DNS records into Cloudflare, then click Verify (runbook step E2)."
      Mark-Done 'email'; return
    }
  }
  $detail = Resend 'GET' "/domains/$($dom.id)" -AllowFail
  if ($detail -and $detail.records) {
    $existing = @(Cf 'GET' "/zones/$zid/dns_records?per_page=200")
    foreach ($rec in $detail.records) {
      $nm = "$($rec.name)"
      $full = if ($nm -eq '@' -or $nm -eq $Domain -or -not $nm) { $Domain } elseif ($nm.EndsWith($Domain)) { $nm } else { "$nm.$Domain" }
      if ($rec.type -eq 'MX' -and $full -eq $Domain) { continue }   # the apex MX belongs to Cloudflare Email Routing
      $dup = @($existing | Where-Object { $_.type -eq $rec.type -and $_.name -eq $full })
      if ($dup.Count -gt 0) { continue }
      $body = @{ type = $rec.type; name = $full; content = "$($rec.value)"; ttl = 3600; proxied = $false }
      if ($rec.type -eq 'MX') { $body['priority'] = [int]$(if ($rec.priority) { $rec.priority } else { 10 }) }
      [void](Cf 'POST' "/zones/$zid/dns_records" $body -AllowFail)
      Write-Ok "DNS $($rec.type) $full"
    }
  }
  [void](Resend 'POST' "/domains/$($dom.id)/verify" -AllowFail)
  for ($i = 0; $i -lt 20; $i++) {
    $d = Resend 'GET' "/domains/$($dom.id)" -AllowFail
    if ($d -and $d.status -eq 'verified') { Write-Ok "Resend verified $Domain for sending"; Mark-Done 'email'; return }
    Write-Info "Resend status: $(if ($d) { $d.status } else { 'unknown' }). Waiting 30 s ($($i + 1)/20)..."
    Start-Sleep -Seconds 30
    if ($i -eq 9) { [void](Resend 'POST' "/domains/$($dom.id)/verify" -AllowFail) }
  }
  Write-Warn2 'Resend has not verified the domain yet. It often takes longer; check the Resend dashboard later. The site still goes live.'
  Mark-Done 'email'
}

function Phase-Headers {
  Write-Phase 7 'Security headers at the Cloudflare edge'
  if ($Plan) { Write-PlanLine 'create the Transform Rule that sets CSP and the other security headers'; return }
  if (-not $script:CfToken) { $script:CfToken = Ask-Secret 'Cloudflare API token' 'GOLIVE_CF_TOKEN' }
  $zone = Get-ZoneId
  if (-not $script:CfToken -or -not $zone) { Write-Warn2 'Skipping the header rule (no token or zone). Add it by hand: docs/cloudflare-headers.md.'; return }
  $doc = Get-Content -LiteralPath (Join-Path $Root 'docs/cloudflare-headers.md') -Raw
  $csp = ''
  if ($doc -match '(?s)### Content-Security-Policy\s*```[a-z]*\s*(.+?)\s*```') { $csp = ($Matches[1] -replace '\s+', ' ').Trim() }
  if (-not $csp -or $csp -notmatch "default-src 'self'") { Stop-GoLive 'Could not read the CSP from docs/cloudflare-headers.md.' 'Add the header rule by hand following that file.' }
  $cspName = if ($CspReportOnly -or [bool](Cfg 'cspReportOnly' $false)) { 'Content-Security-Policy-Report-Only' } else { 'Content-Security-Policy' }
  # Strict-Transport-Security is already set zone-wide by the bootstrap, so it is not repeated here.
  $hdr = [ordered]@{
    'X-Content-Type-Options'       = 'nosniff'
    'Referrer-Policy'              = 'strict-origin-when-cross-origin'
    'Permissions-Policy'           = 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()'
    'Cross-Origin-Opener-Policy'   = 'same-origin'
    'Cross-Origin-Resource-Policy' = 'same-site'
    'X-Frame-Options'              = 'DENY'
  }
  $hdr[$cspName] = $csp
  $h = @{}
  foreach ($k in $hdr.Keys) { $h[$k] = @{ operation = 'set'; value = $hdr[$k] } }
  $ours = @{ description = 'Tophcomm security headers'; enabled = $true; action = 'rewrite'; expression = "(http.host eq `"$Domain`")"; action_parameters = @{ headers = $h } }
  $cur = Cf 'GET' "/zones/$($zone.id)/rulesets/phases/http_response_headers_transform/entrypoint" -AllowFail
  $rules = @()
  if ($cur -and $cur.rules) { $rules = @($cur.rules | Where-Object { $_.description -ne 'Tophcomm security headers' } | ForEach-Object { $_ }) }
  $rules = @($rules) + @($ours)
  $res = Cf 'PUT' "/zones/$($zone.id)/rulesets/phases/http_response_headers_transform/entrypoint" @{ rules = $rules } -AllowFail
  if ($res) { Write-Ok "Security header rule created ($cspName)" } else {
    Write-Warn2 'Could not create the header rule through the API (the token needs Zone > Transform Rules > Edit). Add it by hand with docs/cloudflare-headers.md; the site still works because the same policy is in the page itself.'
  }
  Mark-Done 'headers'
}

function Ensure-WranglerLogin {
  # Wrangler waits only about two minutes for the browser step, so this explains it, retries, and on the second try
  # prints a link to open by hand in the browser where Cloudflare is already signed in.
  $wdir = Join-Path $Root 'workers/contact-form'
  Push-Location $wdir
  try {
    Remove-Item Env:CLOUDFLARE_API_TOKEN -ErrorAction SilentlyContinue
    $env:CLOUDFLARE_ACCOUNT_ID = (Get-State 'accountId')
    $who = Invoke-Native 'npx' @('wrangler','whoami') -Quiet
    if ($who.Out -match 'logged in') { return $true }
    Write-Host ''
    Write-Host '  Wrangler sign-in: one browser step, and you have about 2 minutes to finish it.' -ForegroundColor Yellow
    Write-Host '   1. A browser tab opens on dash.cloudflare.com. Use the browser where you are signed in to Cloudflare.'
    Write-Host '   2. If asked, choose your account, then click Allow.'
    Write-Host '   3. The tab says you are logged in. Come back to this window.'
    for ($try = 1; $try -le 3; $try++) {
      $wa = @('wrangler','login')
      if ($try -eq 2) { $wa = @('wrangler','login','--browser=false'); Write-Info 'Second try: this one prints a link. Copy it into the browser where Cloudflare is signed in, click Allow, then wait here.' }
      $c = Invoke-Interactive 'npx' $wa
      $who = Invoke-Native 'npx' @('wrangler','whoami') -Quiet
      if ($who.Out -match 'logged in') { Write-Ok 'Wrangler is signed in'; return $true }
      Write-Bad "Wrangler sign-in did not finish (try $try of 3, exit code $c)."
      if ($Yes -or $try -ge 3) { break }
      if (-not (Confirm-Step 'Try the sign-in again?' $true)) { break }
    }
    return $false
  } finally { Pop-Location }
}
function Phase-Worker {
  Write-Phase 8 'Forms and console Worker'
  if ($Plan) { Write-PlanLine 'npm ci in workers/contact-form; wrangler login; wrangler deploy; create the Turnstile secret by API; set TURNSTILE_SECRET, RESEND_API_KEY, IP_HASH_SALT'; return }
  $toml = Join-Path $Root 'workers/contact-form/wrangler.toml'
  if ((Get-Content -LiteralPath $toml -Raw) -match 'REPLACE_WITH_KV_NAMESPACE_ID') { Stop-GoLive 'wrangler.toml still has the KV placeholder.' 'Run the cloudflare phase again (GO-LIVE.bat -From cloudflare).' }
  $wdir = Join-Path $Root 'workers/contact-form'
  Push-Location $wdir
  try {
    Must 'npm ci (Worker)' (Invoke-Native 'npm' @('ci','--no-audit','--no-fund')) 'Check your internet connection.'
    # wrangler must use its own browser login, not the limited API token used for the bootstrap
    if (-not (Ensure-WranglerLogin)) { Stop-GoLive 'Wrangler sign-in did not finish.' 'Run GO-LIVE.bat again. When the browser tab opens, click Allow within two minutes (the second try prints a link to open by hand).' }
    Apply-InsightsBindings $toml
    Must 'Worker deploy' (Invoke-WorkerDeploy) 'If it names a route or zone problem, confirm the zone is Active and the token step finished.'
    Write-Ok 'Worker deployed (forms.tophcomm.systems)'

    $secrets = @{}
    $ts = [Environment]::GetEnvironmentVariable('GOLIVE_TURNSTILE_SECRET')
    if (-not $ts) {
      $ts = Get-TurnstileSecret
      if ($ts) {
        Write-Ok 'Turnstile secret created through the Cloudflare API (not shown)'
      } else {
        Write-Info 'Could not create the Turnstile secret automatically.'
        $ts = Ask-Secret 'Turnstile SECRET key (Cloudflare > Turnstile > Tophcomm forms > Rotate secret, then copy)' 'GOLIVE_TURNSTILE_SECRET'
      }
    }
    if ($ts) { $secrets['TURNSTILE_SECRET'] = $ts } else { Write-Warn2 'No Turnstile secret: the forms will reject every submission until it is set (wrangler secret put TURNSTILE_SECRET).' }
    if ($script:ResendKey) { $secrets['RESEND_API_KEY'] = $script:ResendKey }
    else {
      Ensure-ResendKey
      if ($script:ResendKey) { $secrets['RESEND_API_KEY'] = $script:ResendKey } else { Write-Warn2 'No Resend key: the forms cannot email you until you set RESEND_API_KEY.' }
    }
    if (-not (Get-State 'saltSet')) {
      $bytes = New-Object byte[] 32; $rng = [Security.Cryptography.RandomNumberGenerator]::Create(); $rng.GetBytes($bytes)
      $secrets['IP_HASH_SALT'] = [Convert]::ToBase64String($bytes)
    }
    if ($secrets.Count -gt 0) {
      $json = ConvertTo-Json -InputObject $secrets -Compress
      $r = Invoke-Native 'npx' @('wrangler','secret','bulk') -Quiet -StdIn $json
      if ($r.Code -ne 0) { Stop-GoLive 'Setting the Worker secrets failed.' ("Set each one by hand: cd workers\contact-form ; npx wrangler secret put NAME   (" + ($secrets.Keys -join ', ') + ")") }
      if ($secrets.ContainsKey('IP_HASH_SALT')) { Set-State 'saltSet' $true }
      Write-Ok ("Worker secrets set: " + ($secrets.Keys -join ', '))
    }
  } finally { Pop-Location }

  # wait for forms.tophcomm.systems to answer
  Write-Info "Waiting for $FormsBase to answer (a new custom domain can take a few minutes)..."
  $up = $false
  for ($i = 0; $i -lt 20 -and -not $up; $i++) {
    try { $x = Invoke-WebRequest -Uri "$FormsBase/api/config" -UseBasicParsing -TimeoutSec 15; if ($x.StatusCode -eq 200) { $up = $true } } catch { Start-Sleep -Seconds 15 }
  }
  if ($up) { Write-Ok 'The forms Worker is answering' } else { Write-Warn2 "$FormsBase is not answering yet. Give it a few minutes; the checks at the end will test it again." }
  Mark-Done 'worker'
}

function Phase-Vars {
  Write-Phase 9 'Commit the Worker settings and update the GitHub variables'
  $owner = Get-State 'owner'; $repo = Get-State 'repo'; $full = "$owner/$repo"
  if ($Plan) { Write-PlanLine 'commit workers/contact-form/wrangler.toml, push, set VITE_* variables'; return }
  Set-GhVariables $full   # variables first, so any build started by the push already has them
  [void](Invoke-Native 'git' @('add','workers/contact-form/wrangler.toml') -Quiet)
  $pending = (Invoke-Native 'git' @('diff','--cached','--name-only') -Quiet).Out.Trim()
  if ($pending) {
    Must 'git commit' (Invoke-Native 'git' @('commit','-m','Configure Cloudflare Worker identifiers (KV, Access)')) 'Check git user.name and user.email.'
    Must 'git push' (Invoke-Native 'git' @('push','origin','main')) 'Run: gh auth setup-git   then run again.'
    Write-Ok 'wrangler.toml committed and pushed'
  } else { Write-Ok 'wrangler.toml unchanged' }
  Mark-Done 'vars'
}

function Wait-DeployRun([string]$full, [datetime]$since) {
  for ($i = 0; $i -lt 60; $i++) {
    $j = (Invoke-Native 'gh' @('run','list','--workflow','deploy.yml','--repo',$full,'--limit','6','--json','databaseId,status,conclusion,createdAt,event') -Quiet).Out
    # Windows PowerShell 5.1 returns a JSON array as ONE object, so unroll it before reading the fields
    $runs = @()
    try { $parsed = ConvertFrom-Json -InputObject (@($j) -join "`n"); foreach ($x in $parsed) { $runs += $x } } catch { }
    if ($runs.Count -gt 0) {
      $mine = @($runs | Where-Object { ([datetime]$_.createdAt) -ge $since.AddSeconds(-20) })
      $latest = $null
      if ($mine.Count -gt 0) { $latest = $mine | Sort-Object { [datetime]$_.createdAt } -Descending | Select-Object -First 1 }
      if ($latest -and $latest.status -eq 'completed') {
        if ($latest.conclusion -eq 'success') { return $latest }
        if ($latest.conclusion -eq 'cancelled') { Start-Sleep -Seconds 10; continue }
        Write-Bad "The deploy run ended with: $($latest.conclusion)"
        [void](Invoke-Native 'gh' @('run','view',"$($latest.databaseId)",'--repo',$full,'--log-failed'))
        Stop-GoLive 'The GitHub Actions deploy failed.' "Read the log above (also https://github.com/$full/actions). Send me the failing step."
      }
      if ($latest) { Write-Info "Deploy run $($latest.databaseId): $($latest.status)..." } else { Write-Info 'Waiting for the deploy run to start...' }
    }
    Start-Sleep -Seconds 15
  }
  Stop-GoLive 'The deploy did not finish in 15 minutes.' "Open https://github.com/$full/actions and look at the newest run."
}
function Phase-Deploy {
  Write-Phase 10 'Deploy the site with GitHub Actions'
  $owner = Get-State 'owner'; $repo = Get-State 'repo'; $full = "$owner/$repo"
  if ($Plan) { Write-PlanLine 'dispatch deploy.yml and wait for success'; return }
  $t0 = Get-Date
  Must 'Starting the deploy workflow' (Invoke-Native 'gh' @('workflow','run','deploy.yml','--repo',$full) -Quiet) 'Check that Actions are enabled: repository Settings > Actions.'
  Start-Sleep -Seconds 8
  $run = Wait-DeployRun $full $t0
  Write-Ok "Deploy succeeded (run $($run.databaseId))"
  Mark-Done 'deploy'
}

function Set-DnsProxy([string]$zid, [bool]$on) {
  $recs = @(Cf 'GET' "/zones/$zid/dns_records?per_page=200")
  foreach ($r in $recs) {
    if (@('A','AAAA','CNAME') -notcontains $r.type) { continue }
    if ($r.name -ne $Domain -and $r.name -ne "www.$Domain") { continue }
    if ([bool]$r.proxied -eq $on) { continue }
    [void](Cf 'PATCH' "/zones/$zid/dns_records/$($r.id)" @{ proxied = $on } -AllowFail)
  }
}
function Get-StaleWebRecords($recs, [string]$owner) {
  # Cloudflare imports the old records from Namecheap when a site is added. Any web record that does not point at GitHub Pages blocks the certificate.
  $want = ("{0}.github.io" -f "$owner".ToLower())
  $out = @()
  foreach ($r in @($recs)) {
    if (-not $r) { continue }
    $isApex = ($r.name -eq $Domain); $isWww = ($r.name -eq "www.$Domain")
    if (-not ($isApex -or $isWww)) { continue }
    if ($r.type -eq 'A' -and $isApex -and ($PagesA -notcontains "$($r.content)")) { $out += [pscustomobject]@{ rec = $r; action = 'delete' } }
    elseif ($r.type -eq 'AAAA' -and $isApex -and ($PagesAAAA -notcontains "$($r.content)")) { $out += [pscustomobject]@{ rec = $r; action = 'delete' } }
    elseif (($r.type -eq 'A' -or $r.type -eq 'AAAA') -and $isWww) { $out += [pscustomobject]@{ rec = $r; action = 'delete' } }
    elseif ($r.type -eq 'CNAME' -and $isWww -and "$($r.content)".ToLower() -ne $want) { $out += [pscustomobject]@{ rec = $r; action = 'repoint' } }
  }
  return $out
}
function Repair-StaleWebRecords([string]$zid, [string]$owner) {
  $recs = @(Cf 'GET' "/zones/$zid/dns_records?per_page=200")
  $stale = @(Get-StaleWebRecords $recs $owner)
  if ($stale.Count -eq 0) { Write-Ok 'No old web records from a previous host'; return }
  Write-Host ''
  Write-Host '  Old records from the previous website host were found (Cloudflare copied them from Namecheap):' -ForegroundColor Yellow
  foreach ($x in $stale) {
    $verb = 'remove'; if ($x.action -ne 'delete') { $verb = 'point to GitHub Pages' }
    Write-Host ("   {0,-5} {1,-22} {2}   -> {3}" -f $x.rec.type, $x.rec.name, $x.rec.content, $verb)
  }
  if (-not (Confirm-Step 'Replace them so the domain points only at GitHub Pages?' $true)) { Write-Warn2 'Old records left in place: GitHub cannot issue the certificate until they are removed.'; return }
  foreach ($x in $stale) {
    if ($x.action -eq 'delete') { [void](Cf 'DELETE' "/zones/$zid/dns_records/$($x.rec.id)" -AllowFail) }
    else { [void](Cf 'PATCH' "/zones/$zid/dns_records/$($x.rec.id)" @{ content = ("{0}.github.io" -f "$owner".ToLower()); proxied = $false } -AllowFail) }
  }
  Write-Ok 'Old web records replaced (the list above is also in the log, in case you ever need them back)'
}
function Invoke-PagesDomainVerification([string]$owner, [string]$zid) {
  # Verifying the domain for THIS GitHub account is what takes it over from an old account you can no longer open.
  Write-Host ''
  Write-Host '  Take the domain over from the old GitHub account: verify it for this account (you control the DNS, so you can prove it).' -ForegroundColor Yellow
  Write-Host '   1. Open https://github.com/settings/pages   (if this is an organisation: Organization settings > Pages)'
  Write-Host "   2. Click Add a domain, enter $Domain , then Add domain."
  Write-Host ("   3. GitHub shows a TXT record named _github-pages-challenge-{0}.{1} and a value (a long code)." -f "$owner".ToLower(), $Domain)
  try { Start-Process 'https://github.com/settings/pages' } catch { }
  if ($Yes) { return }
  $val = Ask 'Paste the TXT value GitHub shows (or press Enter to add it yourself)'
  $val = ("$val").Trim().Trim('"')
  if ($val) {
    if ($val -notmatch '^[A-Za-z0-9_=.-]{8,}$') { Write-Bad 'That does not look like the code (letters and digits only). Add the TXT record yourself in Cloudflare > DNS.' }
    else {
      $nm = ("_github-pages-challenge-{0}.{1}" -f "$owner".ToLower(), $Domain)
      $have = @(Cf 'GET' "/zones/$zid/dns_records?type=TXT&name=$nm" -AllowFail)
      if ($have.Count -gt 0 -and $have[0]) { Write-Ok 'The verification TXT record is already in Cloudflare' }
      else { $z = Cf 'POST' "/zones/$zid/dns_records" @{ type = 'TXT'; name = $nm; content = $val; ttl = 1 } -AllowFail; if ($z) { Write-Ok "Added the verification TXT record $nm" } else { Write-Bad 'Could not add the TXT record. Add it in Cloudflare > DNS.' } }
    }
  }
  Write-Host '   4. Back on the GitHub page, click Verify. It can take a few minutes; click again if it says not yet.'
  Pause-Step 'When GitHub shows the domain as Verified'
}
function Show-PagesDiagnosis([string]$full, [string]$zid) {
  # Prints what GitHub and DNS actually say (public information only) and names the most likely cause.
  Write-Host ''
  Write-Host '  What GitHub and DNS say right now:' -ForegroundColor Yellow
  $pj = (Invoke-Native 'gh' @('api',"repos/$full/pages") -Quiet).Out
  $pg = $null; try { $pg = ConvertFrom-Json -InputObject (@($pj) -join "`n") } catch { }
  if ($pg) {
    $cs = 'none yet'; if ($pg.https_certificate) { $cs = "$($pg.https_certificate.state)" }
    Write-Info ("Pages: custom domain = '{0}', source = {1}, certificate = {2}" -f $pg.cname, $pg.build_type, $cs)
    $script:PagesCname = "$($pg.cname)"
  } else { Write-Info 'Pages: could not read the Pages settings.' }
  $hj = (Invoke-Native 'gh' @('api',"repos/$full/pages/health") -Quiet).Out
  $h = $null; try { $h = ConvertFrom-Json -InputObject (@($hj) -join "`n") } catch { }
  $d = $null
  if ($h -and $h.domain) {
    $d = $h.domain
    Write-Info ("GitHub DNS check: resolves={0}  pointed at GitHub={1}  other addresses present={2}  behind Cloudflare proxy={3}  valid={4}" -f $d.dns_resolves, $d.is_pointed_to_github_pages_ip, $d.is_non_github_pages_ip_present, $d.is_proxied, $d.is_valid)
    if ($d.reason) { Write-Info "GitHub says: $($d.reason)" }
    if ($d.caa_error) { Write-Info "CAA problem: $($d.caa_error)" }
    if ($d.https_error) { Write-Info "HTTPS problem: $($d.https_error)" }
  } else { Write-Info 'GitHub DNS check: nothing returned yet.' }
  foreach ($srv in @('1.1.1.1','8.8.8.8')) {
    try {
      $ips = @(Resolve-DnsName -Name $Domain -Type A -Server $srv -DnsOnly -ErrorAction Stop | Where-Object { $_.Type -eq 'A' } | ForEach-Object { $_.IPAddress })
      Write-Info ("Resolver {0}: {1} -> {2}" -f $srv, $Domain, ($ips -join ', '))
    } catch { Write-Info ("Resolver {0} could not resolve {1}: {2}" -f $srv, $Domain, $_.Exception.Message) }
  }
  $recs = @()
  try {
    $recs = @(Cf 'GET' "/zones/$zid/dns_records?per_page=200")
    foreach ($r in $recs) {
      if (@('A','AAAA','CNAME','CAA') -notcontains $r.type) { continue }
      if ($r.name -ne $Domain -and $r.name -ne "www.$Domain") { continue }
      Write-Info ("Cloudflare DNS: {0,-5} {1,-22} {2}   proxied={3}" -f $r.type, $r.name, $r.content, $r.proxied)
    }
  } catch { }
  $verdict = ''
  $staleNow = @(Get-StaleWebRecords $recs (Get-State 'owner'))
  if ($staleNow.Count -gt 0) { $verdict = 'Old records from the previous website host are still in DNS (the extra A, AAAA or the www CNAME that does not end in github.io, listed above). Run GO-LIVE.bat again and answer yes to replacing them.' }
  elseif ($d) {
    if ($d.caa_error) { $verdict = 'A CAA record blocks GitHub certificate authority. In Cloudflare > DNS keep a CAA record that allows letsencrypt.org, and delete any CAA record that names only another authority.' }
    elseif ($d.is_proxied -or $d.is_cloudflare_ip) { $verdict = 'GitHub still sees Cloudflare proxy addresses. The proxy must be OFF (grey cloud) for now: wait a few minutes for DNS caches, or switch it off by hand in Cloudflare > DNS.' }
    elseif ($d.is_non_github_pages_ip_present) { $verdict = 'Other address records exist besides GitHub. In Cloudflare > DNS delete any extra A or AAAA record on tophcomm.systems that is not 185.199.108-111.153 or a 2606:50c0 address.' }
    elseif (-not $d.dns_resolves) { $verdict = 'The domain does not resolve for GitHub. Check that Namecheap shows the Cloudflare nameservers. If you added the DNSSEC DS record at Namecheap, remove it (or check that it matches exactly) until the certificate is issued.' }
  }
  if (-not $verdict -and $pg -and -not $pg.cname) { $verdict = 'GitHub has no custom domain set. It may still be claimed by your old GitHub account. The fix is to verify the domain for this account (GO-LIVE.bat offers this step when GitHub refuses the domain).' }
  if ($verdict) { Write-Host "  Most likely cause: $verdict" -ForegroundColor Yellow } else { Write-Info 'No single cause found yet. If it stays like this after the domain is re-added, paste this block into the chat.' }
}
function Phase-Domain {
  Write-Phase 11 "Attach $Domain to GitHub Pages and switch on HTTPS"
  $owner = Get-State 'owner'; $repo = Get-State 'repo'; $full = "$owner/$repo"
  if ($Plan) { Write-PlanLine 'DNS-only, set the custom domain, wait for the certificate, enforce HTTPS, switch the Cloudflare proxy back on'; return }
  if (-not $script:CfToken) { $script:CfToken = Ask-Secret 'Cloudflare API token' 'GOLIVE_CF_TOKEN' }
  $zone = Get-ZoneId
  if (-not $script:CfToken -or -not $zone) { Stop-GoLive 'Need the Cloudflare token and zone for the DNS switch.' 'Run again and paste the token.' }
  $zid = $zone.id
  # GitHub can only issue its certificate while the records point straight at GitHub, so the proxy is off for a few minutes.
  Set-DnsProxy $zid $false
  Write-Ok 'Cloudflare proxy switched off temporarily'
  Repair-StaleWebRecords $zid $owner
  $script:PagesCname = $null
  $set = Invoke-Native 'gh' @('api','-X','PUT',"repos/$full/pages",'-f',"cname=$Domain") -Quiet
  if ($set.Code -ne 0) {
    $why = "$($set.Out)".Trim()
    Write-Warn2 "GitHub did not accept the custom domain yet: $why"
    if ($why -match 'taken|already|verif|in use') {
      Invoke-PagesDomainVerification $owner $zid
      $set = Invoke-Native 'gh' @('api','-X','PUT',"repos/$full/pages",'-f',"cname=$Domain") -Quiet
      if ($set.Code -ne 0) { Write-Info "Still not accepted: $("$($set.Out)".Trim())" }
    }
  }
  $ok = $false
  for ($i = 0; $i -lt 40; $i++) {
    if ($i -eq 4) {
      Show-PagesDiagnosis $full $zid
      if (($null -ne $script:PagesCname) -and ($script:PagesCname -eq '')) {
        Invoke-PagesDomainVerification $owner $zid
        [void](Invoke-Native 'gh' @('api','-X','PUT',"repos/$full/pages",'-f',"cname=$Domain") -Quiet)
      }
    }
    if ($i -eq 12 -or $i -eq 26) {
      Write-Info 'Removing and re-adding the custom domain to restart GitHub DNS check...'
      [void](Invoke-Native 'gh' @('api','-X','PUT',"repos/$full/pages",'-F','cname=null') -Quiet)
      Start-Sleep -Seconds 20
      [void](Invoke-Native 'gh' @('api','-X','PUT',"repos/$full/pages",'-f',"cname=$Domain") -Quiet)
    }
    $pj = (Invoke-Native 'gh' @('api',"repos/$full/pages") -Quiet).Out
    $pg = $null; try { $pg = $pj | ConvertFrom-Json } catch { }
    if ($pg -and $pg.https_certificate -and $pg.https_certificate.state -eq 'approved') { $ok = $true; break }
    $certState = if ($pg -and $pg.https_certificate) { $pg.https_certificate.state } else { 'waiting for DNS check' }
    Write-Info "GitHub certificate: $certState ($($i + 1)/40, 30 s apart)"
    Start-Sleep -Seconds 30
  }
  if (-not $ok) {
    Show-PagesDiagnosis $full $zid
    Write-Warn2 'GitHub has not issued the HTTPS certificate yet. The proxy stays OFF. Run GO-LIVE.bat -From domain again in 10 to 20 minutes.'
    Stop-GoLive 'The certificate is still pending.' 'This is normal for new domains. Re-run later; nothing is broken.'
  }
  $enf = Invoke-Native 'gh' @('api','-X','PUT',"repos/$full/pages",'-F','https_enforced=true') -Quiet
  if ($enf.Code -eq 0) { Write-Ok 'HTTPS enforced' } else { Write-Warn2 'Could not tick "Enforce HTTPS". Do it in repository Settings > Pages.' }
  Set-DnsProxy $zid $true
  Write-Ok 'Cloudflare proxy switched back on (SSL mode Full strict was set by the bootstrap)'
  Mark-Done 'domain'
}

function Test-Url([string]$name, [string]$url, [int[]]$okCodes = @(200), [scriptblock]$bodyTest = $null, [switch]$WarnOnly) {
  $code = 0; $body = ''; $headers = $null
  try {
    $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 25 -MaximumRedirection 5
    $code = [int]$r.StatusCode; $body = [string]$r.Content; $headers = $r.Headers
  } catch {
    try { $code = [int]$_.Exception.Response.StatusCode } catch { $code = 0 }
    try { $headers = $_.Exception.Response.Headers } catch { }
  }
  $pass = ($okCodes -contains $code)
  if ($pass -and $bodyTest) { try { $pass = [bool](& $bodyTest $body $headers) } catch { $pass = $false } }
  $label = "{0}  ({1} -> HTTP {2})" -f $name, $url, $code
  if ($pass) { Write-Ok $label; [void]$script:Results.Add("PASS  $name") }
  elseif ($WarnOnly) { Write-Warn2 $label }
  else { Write-Bad $label; [void]$script:Results.Add("FAIL  $name") }
  return $pass
}
function Phase-Checks {
  Write-Phase 12 'Live checks'
  if ($Plan) { Write-PlanLine 'check the live site, deep links, headers, robots, security.txt, the Worker and the console gate'; return }
  Start-Sleep -Seconds 5
  [void](Test-Url 'Home page over HTTPS' "$SiteBase/" @(200) { param($b) $b -match 'Tophcomm' })
  [void](Test-Url 'Deep link answers 200 (About)' "$SiteBase/about/" @(200) { param($b) $b -match '<title>About' })
  [void](Test-Url 'Deep link answers 200 (product page)' "$SiteBase/products/fs-erp/" @(200) { param($b) $b -match 'FS Softwares ERP' })
  [void](Test-Url 'Unknown page shows the app with HTTP 404' "$SiteBase/no-such-page-xyz" @(404))
  [void](Test-Url 'robots.txt allows crawling and blocks /console' "$SiteBase/robots.txt" @(200) { param($b) ($b -match 'Disallow: /console') -and ($b -notmatch '(?m)^Disallow: /\s*$') })
  [void](Test-Url 'sitemap.xml' "$SiteBase/sitemap.xml" @(200) { param($b) $b -match '<urlset' })
  [void](Test-Url 'security.txt' "$SiteBase/.well-known/security.txt" @(200) { param($b) $b -match 'Contact:' })
  [void](Test-Url 'Page is not marked noindex' "$SiteBase/" @(200) { param($b) $b -notmatch 'noindex' })
  [void](Test-Url 'Security headers present' "$SiteBase/" @(200) { param($b, $h) ($h -ne $null) -and (("$($h['Content-Security-Policy'])$($h['Content-Security-Policy-Report-Only'])") -ne '') -and ("$($h['X-Content-Type-Options'])" -eq 'nosniff') } -WarnOnly)
  [void](Test-Url 'Forms Worker answers' "$FormsBase/api/config" @(200) { param($b) $b -match 'version' })
  [void](Test-Url 'Booking calendar answers' "$FormsBase/api/booking/slots" @(200) { param($b) $b -match '"ok":\s*true' } -WarnOnly)
  [void](Test-Url 'Chat guided questions answer' "$FormsBase/api/chat/flow" @(200) { param($b) $b -match '"ok":\s*true' } -WarnOnly)
  [void](Test-Url 'Refund policy page' "$SiteBase/refunds" @(200) { param($b) $b -match '(?i)refund' } -WarnOnly)
  [void](Test-Url 'Accessibility statement page' "$SiteBase/accessibility" @(200) { param($b) $b -match '(?i)accessib' } -WarnOnly)
  # The console API must refuse a request with no sign-in. Redirects are NOT followed: Access answers 302 to its login page and the Worker
  # answers 401 itself. A followed redirect ends as HTTP 200 (the login page), which proves less, so 200 is not accepted here.
  # curl.exe ships with Windows 10 and 11 and reports the real status code (including 302) without throwing. Windows PowerShell 5.1
  # often cannot read a refused redirect and reports nothing, so curl.exe goes first and Invoke-WebRequest is only the fallback.
  $gcode = 0; $gtxt = ''
  if (Have 'curl.exe') {
    $gtmp = Join-Path $env:TEMP ('tc-gate-' + [guid]::NewGuid().ToString('N') + '.txt')
    try {
      $cr = Invoke-Native 'curl.exe' @('-s','-S','--max-time','25','--max-redirs','0','-o',$gtmp,'-w','%{http_code}',"$FormsBase/api/admin/state") -Quiet
      $cm = [regex]::Match([string]$cr.Out, '(\d{3})\s*$')
      if ($cm.Success) { $gcode = [int]$cm.Groups[1].Value }
      if ((Test-Path -LiteralPath $gtmp)) { $gtxt = [string](Get-Content -LiteralPath $gtmp -Raw -ErrorAction SilentlyContinue) }
    } catch { $gcode = 0 }
    finally { Remove-Item -LiteralPath $gtmp -Force -ErrorAction SilentlyContinue }
  }
  if ($gcode -le 0) {
    try { $gr = Invoke-WebRequest -Uri "$FormsBase/api/admin/state" -UseBasicParsing -TimeoutSec 25 -MaximumRedirection 0; $gcode = [int]$gr.StatusCode; $gtxt = [string]$gr.Content }
    catch { try { $gcode = [int]$_.Exception.Response.StatusCode } catch { $gcode = 0 } }
  }
  $gate = (@(302,401,403) -contains $gcode) -and ($gtxt -notmatch '"draft"')
  $gateLabel = "Console API refuses a request with no sign-in  ($FormsBase/api/admin/state -> HTTP $gcode)"
  if ($gate) { Write-Ok $gateLabel; [void]$script:Results.Add('PASS  Console API gate') }
  elseif ($gcode -le 0) { Write-Warn2 ($gateLabel + '. No answer could be read, so this is NOT a failure. Open that address in a private window: it must show the Cloudflare Access sign-in, never data.') }
  else { Write-Warn2 ($gateLabel + '. Open that address in a private window: it must show the Cloudflare Access sign-in, never data.') }
  [void](Test-Url 'www redirects to the main site' "https://www.$Domain/" @(200) -WarnOnly)
  # A copy of the Worker folder inside .github is never used and makes Dependabot try to update it (it fails every week). Look for it.
  $gho = Get-State 'owner'; $ghr = Get-State 'repo'
  if ($gho -and $ghr -and (Have 'gh')) {
    $sr = Invoke-Native 'gh' @('api',"repos/$gho/$ghr/contents/.github/workers",'--silent') -Quiet
    if ($sr.Code -eq 0) { Write-Warn2 'The repository has a stray folder .github/workers. Nothing uses it and Dependabot keeps failing on it. On GitHub open .github, open workers, use the ... menu, Delete directory, then Commit changes.' }
    else { Write-Ok 'No stray .github/workers folder in the repository' }
  }

  # things the script can see for itself, so the list at the end shows only what is really left
  $mailState = 'unknown'; $dnssecState = 'unknown'
  $hm = Invoke-Http 'GET' "$FormsBase/health"
  $mailOk = [bool]($hm.Code -eq 200 -and $hm.Json -and $hm.Json.mail -eq $true)
  $zidC = Get-State 'zoneId'; $acctC = Get-State 'accountId'
  if ($script:CfToken -and $zidC -and $acctC) {
    $dn = Cf 'GET' "/zones/$zidC/dnssec" -AllowFail
    if ($dn) { $dnssecState = "$($dn.status)" }
    $addr = @(Cf 'GET' "/accounts/$acctC/email/routing/addresses" -AllowFail)
    $mine = @($addr | Where-Object { $_ -and $_.email -eq $ForwardTo })
    if ($mine.Count -gt 0) { if ($mine[0].verified) { $mailState = 'verified' } else { $mailState = 'pending' } }
  }

  Write-Host ''
  $fails = @($script:Results | Where-Object { $_ -like 'FAIL*' }).Count
  $warns = @($script:Results | Where-Object { $_ -like 'WARN*' }).Count
  if ($fails -eq 0) { Mark-Done 'checks' }
  Write-Host ('=' * 78) -ForegroundColor DarkCyan
  if ($fails -eq 0) { Write-Host "  GO-LIVE COMPLETE.  $SiteBase is live.   ($warns warning(s) to look at)" -ForegroundColor Green }
  else { Write-Host "  $fails live check(s) FAILED. See the red lines above and the runbook troubleshooting section." -ForegroundColor Red }
  Write-Host ('=' * 78) -ForegroundColor DarkCyan
  Write-Host ''
  Write-Host '  STILL ON YOU (cannot be done by a script):' -ForegroundColor Yellow
  $todo = New-Object System.Collections.ArrayList
  if ($mailState -eq 'verified') { Write-Host "   (done) Email forwarding to $ForwardTo is verified." -ForegroundColor DarkGreen }
  elseif ($mailState -eq 'pending') { [void]$todo.Add("Click the verification link Cloudflare emailed to $ForwardTo. It is still pending, so mail does not forward yet.") }
  else { [void]$todo.Add("Click the verification link Cloudflare emailed to $ForwardTo (mail does not forward until you do; the script could not check it).") }
  if ($dnssecState -eq 'active') { Write-Host '   (done) DNSSEC is active.' -ForegroundColor DarkGreen }
  elseif (Get-State 'dnssecDs') { [void]$todo.Add("Namecheap > Domain > Advanced DNS > DNSSEC: add the DS record  $(Get-State 'dnssecDs')   (Cloudflare shows: $dnssecState)") }
  [void]$todo.Add("Open $SiteBase/console , sign in with Cloudflare Access, and check Overview.")
  [void]$todo.Add('Send a test message through the contact form and the quote wizard; confirm the email arrives.')
  [void]$todo.Add('Console > Bookings: check your call hours (the built-in calendar is on by default; a Cal.com link under Integrations is optional). Console > Partners: names and photos.')
  [void]$todo.Add('Read the warnings above, then tighten DMARC to p=quarantine after two weeks of clean reports.')
  if ($mailOk) { Write-Host '   (done) The Worker reports form mail is set up (Cloudflare Email Routing, no key needed).' -ForegroundColor DarkGreen }
  else { [void]$todo.Add('The Worker does not report form mail as set up yet: run FIX-FORM.bat (it needs no key) so the forms can email you.') }
  $i = 0
  foreach ($t in $todo) { $i++; Write-Host ("   {0}. {1}" -f $i, $t) }
  if (Get-State 'needsYou') {
    $extra = @((Get-State 'needsYou') -split "`n" | Where-Object { $_.Trim() -and $_ -notmatch 'verification email|Turnstile secret|DS record|DNSSEC' })
    if ($extra.Count -gt 0) { Write-Host ''; Write-Host '  From the Cloudflare bootstrap:' -ForegroundColor Yellow; foreach ($x in $extra) { Write-Host ("   " + $x.Trim()) } }
  }
  try { New-Item -ItemType Directory -Force -Path $LogDir | Out-Null; $k = 0; $lines = @('Tophcomm Systems go-live: what is left (public information only)', ''); foreach ($t in $todo) { $k++; $lines += "$k. $t" }; $lines | Set-Content -LiteralPath (Join-Path $LogDir 'NEXT-STEPS.txt') -Encoding ASCII } catch { }
  if (-not $Yes -and $fails -eq 0 -and -not $Plan) {
    if (Confirm-Step 'Open the site, the console and the GitHub Actions page now?' $true) {
      Start-Process $SiteBase; Start-Process "$SiteBase/console"; Start-Process ("https://github.com/{0}/{1}/actions" -f (Get-State 'owner'), (Get-State 'repo'))
    }
  }
}

function Show-Board {
  Write-Host ''
  Write-Host '  Where things stand' -ForegroundColor Cyan
  $n = 0
  foreach ($p in $Phases) {
    $n++
    if ($p -eq 'inputs' -or (Should-Run $p)) { $tag = 'will run'; $col = 'White' } else { $tag = 'done'; $col = 'DarkGreen' }
    Write-Host ("   {0,2}  {1,-11} {2}" -f $n, $p, $tag) -ForegroundColor $col
  }
}
function Collect-Secrets {
  # When the slow Cloudflare phase is already behind us, ask for the two keys ONCE, now, so the rest runs without stopping.
  if ($Plan -or $Yes) { return }
  $pending = @($Phases | Where-Object { $_ -ne 'inputs' -and (Should-Run $_) })
  if ($pending -contains 'cloudflare') { return }   # first run: each phase asks in order, after the nameserver wait
  if (($pending -contains 'worker') -and (Test-Path -LiteralPath (Join-Path $Root 'workers/contact-form/node_modules/.bin'))) {
    Write-Host ''
    Write-Host '  First, sign in to Wrangler now, while you are at the keyboard (the deploy step needs it later):' -ForegroundColor Yellow
    [void](Ensure-WranglerLogin)   # if it fails here, the Worker phase tries again
  }
  $hardCf = @($pending | Where-Object { @('email','headers','worker','domain') -contains $_ }).Count -gt 0
  $softCf = ($pending -contains 'checks')
  $needResend = ($pending -contains 'email') -or ($pending -contains 'worker')
  if (-not ($hardCf -or $softCf -or $needResend)) { return }
  Write-Host ''
  Write-Host '  Keys, typed once, so the rest runs without stopping:' -ForegroundColor Yellow
  if ($hardCf -or $softCf) { Write-Host '   - Cloudflare API token: My Profile > API Tokens > your token. If you did not copy it, press Roll and copy the new value.' }
  if ($needResend) { Write-Host '   - Resend API key (starts with re_): resend.com > API Keys > Create API Key > Full access. Enter skips it; add it later with GO-LIVE.bat -From email.' }
  Write-Host '   Nothing you type is shown or saved. The Turnstile secret and the Worker secrets are created and set for you.'
  if ($hardCf) { [void](Ensure-CfToken) } elseif ($softCf) { [void](Ensure-CfToken -Soft) }
  if ($needResend) { Ensure-ResendKey }
}

# ================================================================== FORM FIX (FIX-FORM.bat)
function Test-MailPath {
  # Asks Resend directly (with the key held in memory) whether the sender domain is verified, then sends one real test email.
  # This shows the exact reason when the website form still fails, without anyone reading server logs.
  Write-Host ''
  Write-Info 'Testing the mail path directly with Resend (so we know whether mail is the problem) ...'
  $verified = $false
  $dm = $null
  $list = Resend 'GET' '/domains' -AllowFail
  if ($list -and $list.data) { $dm = @($list.data | Where-Object { $_.name -eq $Domain })[0] }
  if (-not $list) {
    Write-Bad 'Resend did not answer the domain list. Either the key was refused or Resend could not be reached; the test email below shows which.'
  } elseif (-not $dm) {
    Write-Bad "Resend does not list $Domain on this account. The form cannot send until the domain is added and verified."
  } else {
    $det = Resend 'GET' "/domains/$($dm.id)" -AllowFail
    $st = if ($det) { "$($det.status)" } else { "$($dm.status)" }
    if ($st -eq 'verified') { $verified = $true; Write-Ok "Resend shows $Domain as verified" }
    else {
      Write-Bad "Resend shows $Domain as '$st'. Resend refuses to send from forms@$Domain until it is verified, and that is why the form fails."
      if ($det -and $det.records) {
        foreach ($r in $det.records) { if ("$($r.status)" -ne 'verified') { Write-Host ("     still waiting: {0} {1}  ({2})" -f $r.type, $r.name, $r.status) -ForegroundColor Yellow } }
      }
      Write-Host '     What to do: in Cloudflare > DNS, the records above must exist with the grey cloud (DNS only). Then run FIX-FORM.bat again, or click Verify on the domain in the Resend dashboard.' -ForegroundColor Yellow
      [void](Resend 'POST' "/domains/$($dm.id)/verify" -AllowFail)
    }
  }
  $body = @{ from = "Tophcomm Forms <forms@$Domain>"; to = @("sales@$Domain"); subject = 'Tophcomm mail test'; text = 'If you can read this, the website form can email you.' }
  $p = @{ Method = 'POST'; Uri = "$ResendBase/emails"; Headers = @{ Authorization = "Bearer $($script:ResendKey)" }; ContentType = 'application/json'; Body = (ConvertTo-Json -InputObject $body -Compress); ErrorAction = 'Stop' }
  try {
    [void](Invoke-RestMethod @p)
    Write-Ok "Resend accepted a test email from forms@$Domain to sales@$Domain. Check your Gmail (and Spam) in a minute."
    return $true
  } catch {
    Write-Bad ("Resend refused the test email: " + (Read-ApiError $_))
    if (-not $verified) { Write-Host '     This matches the unverified domain above.' -ForegroundColor Yellow }
    return $false
  }
}
function Update-WorkerMailConfig([string]$toml) {
  # The user replaces only the .bat, so an older wrangler.toml may lack the mail settings. Add them in place.
  $t = [IO.File]::ReadAllText($toml)
  $nl = if ($t -match "`r`n") { "`r`n" } else { "`n" }
  $notify = [string](Cfg 'notifyTo' 'ffs.fssoftwares@gmail.com')
  if ($notify -notmatch '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$') { $notify = 'ffs.fssoftwares@gmail.com' }
  $changed = $false
  if ($t -notmatch '(?m)^\s*NOTIFY_TO\s*=') {
    if ($t -match '(?m)^\[vars\]') {
      $rxVars = New-Object Text.RegularExpressions.Regex('(?m)^\[vars\][ \t]*\r?\n')
      $t = $rxVars.Replace($t, ('[vars]' + $nl + 'NOTIFY_TO = "' + $notify + '"' + $nl), 1)
      $changed = $true
    } else { Stop-GoLive 'wrangler.toml has no [vars] section.' 'Unzip the newest package over the folder, then run FIX-FORM.bat again.' }
  }
  if ($t -notmatch '(?m)^\[\[send_email\]\]') {
    if (-not $t.EndsWith("`n")) { $t += $nl }
    $t += $nl + '[[send_email]]' + $nl + 'name = "MAIL"' + $nl
    $changed = $true
  }
  if ($changed) {
    [IO.File]::WriteAllText($toml, $t, (New-Object Text.UTF8Encoding($false)))
    Write-Ok 'wrangler.toml now has the Cloudflare mail settings'
  } else { Write-Ok 'wrangler.toml already has the Cloudflare mail settings' }
}

function Ensure-AccessValues([string]$toml) {
  # The console's sign-in check needs the Zero Trust team domain and the Access application AUD tag (both public identifiers, not secrets)
  # in wrangler.toml. A fresh package ships them blank. Fill them from the saved run, else ask once. Never blocks the deploy.
  $tx = [IO.File]::ReadAllText($toml)
  $team = ''; $audTag = ''
  if ($tx -match 'ACCESS_TEAM_DOMAIN\s*=\s*"([^"]*)"') { $team = $Matches[1] }
  if ($tx -match 'ACCESS_AUD\s*=\s*"([^"]*)"') { $audTag = $Matches[1] }
  if ($team -and $audTag) { return }
  if (-not $team) { $team = [string](Get-State 'accessTeamDomain' '') }
  if ($team -and $team -notmatch '\.') { $team = $team + '.cloudflareaccess.com' }
  if (-not $audTag) { $audTag = [string](Get-State 'accessAud' '') }
  if ($audTag -and $audTag -notmatch '^[0-9a-f]{64}$') { $audTag = '' }
  if (-not $team) {
    Write-Host ''
    Write-Info 'The console sign-in check needs your Zero Trust team name (public, not a secret).'
    $tn = Ask-Valid 'Zero Trust team name (the part before .cloudflareaccess.com; Enter to skip)' '' '^[a-z0-9-]{1,63}$' 'Letters, numbers and hyphens only.' -Optional
    if ($tn) { $team = $tn + '.cloudflareaccess.com' }
  }
  if (-not $audTag) {
    Write-Host ''
    Write-Info 'The console sign-in check also needs the Access application AUD tag (64 letters and numbers, public, not a secret).'
    Write-Info 'Cloudflare: one.dash.cloudflare.com > Access > Applications (Access controls in newer menus) > Tophcomm console API > Edit > Overview > Application Audience (AUD) Tag > copy.'
    try { Start-Process 'https://one.dash.cloudflare.com/' } catch { Write-Info 'Open https://one.dash.cloudflare.com/ yourself.' }
    $audTag = Ask-Valid 'Application Audience (AUD) Tag (Enter to skip)' '' '^[0-9a-f]{64}$' 'It is 64 lowercase letters and numbers.' -Optional
  }
  $changedAcc = $false
  if ($team) {
    $tx = [regex]::Replace($tx, 'ACCESS_TEAM_DOMAIN\s*=\s*"[^"]*"', ('ACCESS_TEAM_DOMAIN = "' + $team + '"')); Set-State 'accessTeamDomain' $team; $changedAcc = $true
  }
  if ($audTag) {
    $tx = [regex]::Replace($tx, 'ACCESS_AUD\s*=\s*"[^"]*"', ('ACCESS_AUD = "' + $audTag + '"')); Set-State 'accessAud' $audTag; $changedAcc = $true
  }
  if ($changedAcc) { [IO.File]::WriteAllText($toml, $tx, (New-Object Text.UTF8Encoding($false))) }
  if ($team -and $audTag) { Write-Ok 'Console sign-in settings are in wrangler.toml' }
  else { Write-Warn2 'The console will refuse sign-in until both the Zero Trust team name and the AUD tag are set. Run the launcher again to add them; the site itself is not affected.' }
}

function Invoke-WorkerDeploy {
  # One place for every Worker deploy. Fills the Access values first. Handles a missing workers.dev subdomain (code 10063), which
  # Cloudflare requires before it accepts the cron schedule: opening the Workers page creates it, then the deploy is retried once.
  $tomlPath = Join-Path $Root 'workers\contact-form\wrangler.toml'
  if (Test-Path -LiteralPath $tomlPath) { Ensure-AccessValues $tomlPath }
  $dep = Invoke-Native 'npx' @('wrangler','deploy')
  if ($dep.Code -ne 0 -and ([string]$dep.Out -match '10063|workers\.dev subdomain')) {
    $acctSub = [string](Get-State 'accountId' (Cfg 'cloudflareAccountId' ''))
    $subUrl = 'https://dash.cloudflare.com/'
    if ($acctSub -match $RxAcct) { $subUrl = 'https://dash.cloudflare.com/' + $acctSub + '/workers-and-pages' }
    Write-Host ''
    Write-Warn2 'Cloudflare needs a workers.dev subdomain on the account before it accepts the Worker schedule. The Worker itself is already uploaded.'
    Write-Info 'Opening the Workers page. Cloudflare creates the subdomain when the page first loads (if it asks you to pick a name, pick any). Then come back here.'
    try { Start-Process $subUrl } catch { Write-Info "Open this page yourself: $subUrl" }
    Pause-Step 'When the Workers page has loaded'
    $dep = Invoke-Native 'npx' @('wrangler','deploy')
  }
  return $dep
}

function Restore-KvViaWrangler([string]$toml) {
  # Fallback when the Cloudflare API token cannot use KV: your Wrangler sign-in can. Finds the FORMS_KV id (creates the namespace only if
  # it does not exist) and writes it over the placeholder in wrangler.toml. Never prints a token. Returns $true when the id was written.
  $wdir = Split-Path -Parent $toml
  $acctKv = [string](Get-State 'accountId' (Cfg 'cloudflareAccountId' ''))
  $kvId = ''
  Write-Info 'Reading the KV namespace through your Wrangler sign-in instead.'
  try {
    if ($acctKv -match $RxAcct) { $env:CLOUDFLARE_ACCOUNT_ID = $acctKv }
    foreach ($attempt in 1..2) {
      Push-Location $wdir
      try { $rk = Invoke-Native 'npx' @('wrangler','kv','namespace','list') -Quiet } finally { Pop-Location }
      if ($rk.Code -eq 0) {
        foreach ($mk in [regex]::Matches([string]$rk.Out, '\{[^{}]*\}')) {
          $blk = $mk.Value
          if ($blk -match '"title"\s*:\s*"FORMS_KV"' -and $blk -match '"id"\s*:\s*"([0-9a-fA-F]{32})"') { $kvId = $Matches[1]; break }
        }
      }
      if ($kvId) { break }
      if ($attempt -eq 1) {
        Write-Info 'No FORMS_KV namespace was found. Creating it through Wrangler.'
        Push-Location $wdir
        try { [void](Invoke-Native 'npx' @('wrangler','kv','namespace','create','FORMS_KV') -Quiet) } finally { Pop-Location }
      }
    }
  } finally { Remove-Item Env:CLOUDFLARE_ACCOUNT_ID -ErrorAction SilentlyContinue }
  if (-not $kvId) { return $false }
  $tt = [IO.File]::ReadAllText($toml)
  $tt = $tt.Replace('REPLACE_WITH_KV_NAMESPACE_ID', $kvId)
  [IO.File]::WriteAllText($toml, $tt, (New-Object Text.UTF8Encoding($false)))
  Write-Ok 'KV namespace id restored through your Wrangler sign-in'
  return $true
}

function Restore-WorkerToml([string]$toml) {
  # wrangler.toml loses its Cloudflare values when a newer package is unzipped over the folder. Put them back from the account.
  if ((Get-Content -LiteralPath $toml -Raw) -notmatch 'REPLACE_WITH_KV_NAMESPACE_ID') { return }
  Write-Host ''
  Write-Info 'wrangler.toml has lost its Cloudflare values (a newer package was probably unzipped over the folder).'
  Write-Info 'Restoring them from your Cloudflare account. This is the one place a Cloudflare API token is needed.'
  [void](Ensure-CfToken)
  $acctFix = [string](Get-State 'accountId' (Cfg 'cloudflareAccountId' ''))
  if ($acctFix -notmatch $RxAcct) { $acctFix = Ask-Valid 'Cloudflare Account ID (32 characters, in the dashboard address after dash.cloudflare.com/)' '' $RxAcct 'It is 32 letters and numbers.' }
  Set-State 'accountId' $acctFix
  $env:CLOUDFLARE_API_TOKEN = $script:CfToken; $env:CLOUDFLARE_ACCOUNT_ID = $acctFix
  try {
    $rf = Invoke-Native 'node' @('scripts/cloudflare-bootstrap.mjs','--restore-only','--write-wrangler')
    Must 'Restoring wrangler.toml from Cloudflare' $rf 'Read the error above. Usually a missing token permission (runbook step C3).'
  } finally { Remove-Item Env:CLOUDFLARE_API_TOKEN -ErrorAction SilentlyContinue; Remove-Item Env:CLOUDFLARE_ACCOUNT_ID -ErrorAction SilentlyContinue }
  if ((Get-Content -LiteralPath $toml -Raw) -match 'REPLACE_WITH_KV_NAMESPACE_ID') { [void](Restore-KvViaWrangler $toml) }
  if ((Get-Content -LiteralPath $toml -Raw) -match 'REPLACE_WITH_KV_NAMESPACE_ID') { Stop-GoLive 'wrangler.toml still has the KV placeholder after restoring.' 'Check that the Wrangler sign-in finished (click Allow within two minutes), or add Account > Workers KV Storage > Edit to the Cloudflare token (Edit it, do not Roll), then run the launcher again.' }
  Write-Ok 'wrangler.toml restored'
}

function Get-AnalyticsDbId([string]$wdir) {
  # Returns the id of the D1 database "tophcomm-analytics", or '' when it does not exist (or the list could not be read).
  Push-Location $wdir
  try { $r = Invoke-Native 'npx' @('wrangler','d1','list','--json') -Quiet } finally { Pop-Location }
  if ($r.Code -ne 0) { return '' }
  $m = [regex]::Match([string]$r.Out, '(?s)\[.*\]')
  if (-not $m.Success) { return '' }
  try { $items = ConvertFrom-Json -InputObject $m.Value } catch { return '' }
  foreach ($d in @($items)) {
    if ($d.name -eq 'tophcomm-analytics') { $id = [string]$d.uuid; if (-not $id) { $id = [string]$d.id }; if ($id -match '^[0-9a-fA-F-]{36}$') { return $id } }
  }
  return ''
}
function Update-WorkerInsightsConfig([string]$toml, [string]$dbId) {
  # Adds (or corrects) the AI, D1 and cron settings in wrangler.toml. Idempotent. The repository file ships without them on purpose,
  # because a placeholder database id would make every other deploy fail.
  $t = [IO.File]::ReadAllText($toml)
  $nl = if ($t -match "`r`n") { "`r`n" } else { "`n" }
  $changed = $false
  if (-not $t.EndsWith("`n")) { $t += $nl }
  if ($t -notmatch '(?m)^\[ai\]') { $t += $nl + '[ai]' + $nl + 'binding = "AI"' + $nl; $changed = $true }
  if ($t -notmatch '(?m)^\[\[d1_databases\]\]') {
    $t += $nl + '[[d1_databases]]' + $nl + 'binding = "DB"' + $nl + 'database_name = "tophcomm-analytics"' + $nl + 'database_id = "' + $dbId + '"' + $nl
    $changed = $true
  } elseif ($t -notmatch ('database_id\s*=\s*"' + [regex]::Escape($dbId) + '"')) {
    $rxId = New-Object Text.RegularExpressions.Regex('(?m)^(database_id\s*=\s*")[^"]*(")')
    $t = $rxId.Replace($t, ('${1}' + $dbId + '${2}'), 1)
    $changed = $true
  }
  if ($t -notmatch '(?m)^\[triggers\]') { $t += $nl + '[triggers]' + $nl + 'crons = ["17 3 * * *"]' + $nl; $changed = $true }
  if ($changed) {
    [IO.File]::WriteAllText($toml, $t, (New-Object Text.UTF8Encoding($false)))
    Write-Ok 'wrangler.toml now has the AI assistant and analytics settings'
  } else { Write-Ok 'wrangler.toml already has the AI assistant and analytics settings' }
}
function Apply-InsightsBindings([string]$toml) {
  # Used by the other launchers: when the analytics database already exists, keep the AI and analytics bindings on every deploy,
  # so redeploying the Worker never silently switches them off. Never creates anything and never stops the run.
  try {
    $wdir = Split-Path -Parent $toml
    $id = Get-AnalyticsDbId $wdir
    if ($id) { Update-WorkerInsightsConfig $toml $id } else { Write-Info 'AI assistant and analytics are not set up yet. ADD-AI-ANALYTICS.bat does that when you are ready.' }
  } catch { Write-Warn2 'Could not check the analytics database; continuing without it.' }
}
function Invoke-Http([string]$method, [string]$url, $body = $null, [string]$origin = '') {
  $hdr = @{}
  if ($origin) { $hdr['Origin'] = $origin }
  $req = @{ Uri = $url; Method = $method; UseBasicParsing = $true; TimeoutSec = 40; Headers = $hdr }
  if ($null -ne $body) { $req['Body'] = (ConvertTo-Json -InputObject $body -Compress -Depth 6); $req['ContentType'] = 'application/json' }
  $code = 0; $text = ''
  try { $resp = Invoke-WebRequest @req; $code = [int]$resp.StatusCode; $text = [string]$resp.Content }
  catch {
    try { $code = [int]$_.Exception.Response.StatusCode } catch { }
    try { if ($_.ErrorDetails -and $_.ErrorDetails.Message) { $text = [string]$_.ErrorDetails.Message } } catch { }
    if (-not $text) { try { $rd = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream()); $text = $rd.ReadToEnd() } catch { } }
  }
  $parsed = $null
  if ($text) { try { $parsed = ConvertFrom-Json -InputObject $text } catch { } }
  return @{ Code = $code; Json = $parsed; Text = $text }
}

function Test-AiLive {
  Write-Info 'Testing the live AI assistant end to end, with one real question ...'
  $feat = Invoke-Http 'GET' "$FormsBase/api/features" $null $SiteBase
  if ($feat.Code -eq 200 -and $feat.Json -and $feat.Json.chat) { Write-Ok ("The chat is on, assistant name: " + $feat.Json.chat.name) }
  elseif ($feat.Code -eq 200 -and $feat.Json) { Write-Warn2 'The chat is switched off (Console > AI employee) or the Worker is not ready yet. Run the health address in a minute.'; return $false }
  else { Write-Warn2 ("The features address answered HTTP " + $feat.Code + ". The Worker may still be starting: try again in a minute."); return $false }
  $evil = Invoke-Http 'POST' "$FormsBase/api/chat/session" @{} 'https://evil.example'
  if ($evil.Code -eq 403) { Write-Ok 'A request from another website is refused (HTTP 403)' } else { Write-Warn2 ("A request from another website was NOT refused (HTTP " + $evil.Code + "). Send me this window.") }
  $sess = Invoke-Http 'POST' "$FormsBase/api/chat/session" @{} $SiteBase
  if (-not ($sess.Code -eq 200 -and $sess.Json -and $sess.Json.token)) { Write-Warn2 ("Could not open a chat session (HTTP " + $sess.Code + ")."); return $false }
  $turn = @(@{ role = 'user'; content = 'In one sentence, what does Tophcomm Systems do?' })
  $ans = Invoke-Http 'POST' "$FormsBase/api/chat" @{ token = $sess.Json.token; messages = $turn } $SiteBase
  if ($ans.Code -eq 200 -and $ans.Json -and $ans.Json.ok) {
    $said = ([string]$ans.Json.reply) -replace '\s+', ' '
    if ($said.Length -gt 170) { $said = $said.Substring(0, 170) + '...' }
    Write-Ok ('Toph answered: ' + $said)
    [void]$script:Results.Add('PASS  AI assistant answers')
    return $true
  }
  $err = ''
  if ($ans.Json -and $ans.Json.error) { $err = [string]$ans.Json.error }
  if ($err -eq 'ai_unavailable') { Write-Warn2 'Every AI model failed. Cloudflare Dashboard > AI > Workers AI: accept the terms once. If it persists, a model was retired: set a current model name in Console > AI employee > Model.' }
  elseif ($err -eq 'ai_not_set_up') { Write-Warn2 'The Worker has no AI binding. Run SETUP-ALL.bat or ADD-AI-ANALYTICS.bat again.' }
  elseif ($err -eq 'chat_off') { Write-Warn2 'The chat is switched off. Console > AI employee > switch it on.' }
  elseif ($ans.Code -eq 429) { Write-Warn2 'A chat limit was reached (this is the safety cap, not a fault).' }
  else { Write-Warn2 ("The assistant did not answer (HTTP " + $ans.Code + ", " + $err + ").") }
  return $false
}

function Test-BookingLive {
  Write-Info 'Testing the live booking calendar ...'
  $r = Invoke-Http 'GET' "$FormsBase/api/booking/slots" $null $SiteBase
  if ($r.Code -eq 200 -and $r.Json -and $r.Json.ok -and $r.Json.enabled -eq $true) {
    $n = @($r.Json.slots).Count
    if ($n -gt 0) { Write-Ok ("The booking calendar is on: $n free times, the first is " + $r.Json.slots[0] + ' (UTC)'); [void]$script:Results.Add('PASS  Booking calendar'); return $true }
    Write-Warn2 'The booking calendar is on but has no free times. Console > Bookings: check the days, hours and notice period.'
    return $false
  }
  if ($r.Code -eq 200 -and $r.Json -and $r.Json.enabled -eq $false) { Write-Warn2 'The booking calendar is switched off (Console > Bookings). The Book a call button shows the email option.'; return $false }
  Write-Warn2 ("The booking calendar answered HTTP " + $r.Code + ". Run SETUP-ALL.bat so the Worker has the newest code.")
  return $false
}

function Invoke-AddAi {
  param([switch]$Chain)
  Write-Phase 'AI' 'Add the AI employee and the analytics'
  Write-Host '  This adds, to the Worker you already have:'
  Write-Host '    - Toph, the AI assistant (Cloudflare Workers AI, free tier, no key) with a chat window on the website'
  Write-Host '    - first-party analytics (no cookies, no raw IP addresses) and the Insights dashboard in the console'
  if (-not $Chain) { Write-Host '  You only click Allow in one browser tab. It does not touch the website files, GitHub or the domain settings.' }
  if ($Plan) { Write-PlanLine 'sign in to Wrangler; create the D1 database tophcomm-analytics if missing; run the migration; patch wrangler.toml; wrangler deploy; check /health'; return }
  $toml = Join-Path $Root 'workers/contact-form/wrangler.toml'
  if (-not (Test-Path -LiteralPath $toml)) { Stop-GoLive 'The Worker folder was not found.' 'Run ADD-AI-ANALYTICS.bat from inside the unzipped project folder.' }
  $wdir = Join-Path $Root 'workers/contact-form'
  try { Copy-Item -LiteralPath $toml -Destination ($toml + '.bak') -Force } catch { }   # safety copy before anything is patched
  $mig = Join-Path $wdir 'migrations/0001_init.sql'
  if (-not (Test-Path -LiteralPath $mig)) { Stop-GoLive 'The analytics migration file is missing (workers/contact-form/migrations/0001_init.sql).' 'Unzip the newest package over the folder, then run ADD-AI-ANALYTICS.bat again.' }
  Write-Host ''
  Write-Host '  Sign in to Wrangler now, while you are at the keyboard:' -ForegroundColor Yellow
  Push-Location $wdir
  try {
    if (-not (Test-Path -LiteralPath (Join-Path $wdir 'node_modules/.bin'))) {
      Must 'npm ci (Worker)' (Invoke-Native 'npm' @('ci','--no-audit','--no-fund')) 'Check your internet connection.'
    }
    if (-not (Ensure-WranglerLogin)) { Stop-GoLive 'Wrangler sign-in did not finish.' 'Run ADD-AI-ANALYTICS.bat again. When the browser tab opens, click Allow within two minutes.' }
  } finally { Pop-Location }
  Restore-WorkerToml $toml
  Update-WorkerMailConfig $toml

  $dbId = Get-AnalyticsDbId $wdir
  if ($dbId) { Write-Ok 'The analytics database already exists' }
  else {
    Push-Location $wdir
    try {
      $c = Invoke-Native 'npx' @('wrangler','d1','create','tophcomm-analytics','--location','apac') -StdIn 'n'
      Must 'Creating the analytics database' $c 'If it says the name exists, run ADD-AI-ANALYTICS.bat again. If it says you need to enable D1, open Cloudflare Dashboard > Storage and databases > D1 once.'
    } finally { Pop-Location }
    $dbId = Get-AnalyticsDbId $wdir
    if (-not $dbId) { Stop-GoLive 'The database was created but its id could not be read.' 'Open Cloudflare Dashboard > Storage and databases > D1 > tophcomm-analytics, copy the Database ID, put it in wrangler.toml under [[d1_databases]] as database_id, then run this again.' }
    Write-Ok 'Analytics database created'
  }
  Update-WorkerInsightsConfig $toml $dbId

  Push-Location $wdir
  try {
    $m = Invoke-Native 'npx' @('wrangler','d1','execute','tophcomm-analytics','--remote','--file=migrations/0001_init.sql','--yes')
    Must 'Creating the analytics tables' $m 'Read the error above. The file is safe to run more than once.'
    Write-Ok 'Analytics tables are ready'
    Must 'Worker deploy' (Invoke-WorkerDeploy) 'If it names the ai binding, accept the Workers AI terms once: Cloudflare Dashboard > AI > Workers AI. If it names a route or zone problem, run GO-LIVE.bat -From cloudflare.'
    Write-Ok 'Worker deployed with the AI assistant and analytics'
  } finally { Pop-Location }

  Write-Info "Checking $FormsBase/health ..."
  $okChat = $false; $okAn = $false
  for ($i = 0; $i -lt 10 -and -not ($okChat -and $okAn); $i++) {
    try {
      $x = Invoke-WebRequest -Uri "$FormsBase/health" -UseBasicParsing -TimeoutSec 15
      $o = ConvertFrom-Json -InputObject $x.Content
      if ($o.chat -eq $true) { $okChat = $true }
      if ($o.analytics -eq $true) { $okAn = $true }
    } catch { }
    if (-not ($okChat -and $okAn)) { Start-Sleep -Seconds 6 }
  }
  if ($okAn) { Write-Ok 'The Worker reports analytics: on' } else { Write-Warn2 'The Worker did not report analytics yet. Open the health address in a browser in a minute: it should show analytics true.' }
  if ($okChat) { Write-Ok 'The Worker reports the AI assistant: ready' } else { Write-Warn2 'The Worker did not report the AI assistant yet. Check Cloudflare Dashboard > AI > Workers AI is enabled, then run this again.' }
  if ($okChat) { [void](Test-AiLive) }
  [void](Test-BookingLive)
  if ($Chain) { return }
  Write-Host ''
  Write-Host '  NEXT (2 minutes):' -ForegroundColor Green
  Write-Host '   1. Run GO-LIVE.bat -Only github,deploy so the website itself gets the chat window and the visit tracking.'
  Write-Host '   2. Open https://tophcomm.systems/console: the new tabs are Insights and AI employee.'
  Write-Host '   3. In AI employee, press Test with a question. Everything there can be edited and switched on or off.'
}
function Invoke-FixFormRouting {
  Write-Phase 'FIX' 'Fix the website contact form (no mail key needed)'
  Write-Host '  The form mail now goes out through Cloudflare Email Routing, which your domain already uses.'
  Write-Host '  There is no Resend account, no API key and nothing to paste. The only step you do is click Allow in a browser tab.'
  Write-Host '  It does not touch the website, GitHub or the domain settings.'
  if ($Plan) { Write-PlanLine 'add the mail settings to wrangler.toml; sign in to Wrangler; wrangler deploy; check /health reports mail true'; return }
  $toml = Join-Path $Root 'workers/contact-form/wrangler.toml'
  if (-not (Test-Path -LiteralPath $toml)) { Stop-GoLive 'The Worker folder was not found.' 'Run FIX-FORM.bat from inside the unzipped project folder.' }
  $wdir = Join-Path $Root 'workers/contact-form'
  Write-Host ''
  Write-Host '  Sign in to Wrangler now, while you are at the keyboard:' -ForegroundColor Yellow
  Push-Location $wdir
  try {
    if (-not (Test-Path -LiteralPath (Join-Path $wdir 'node_modules/.bin'))) {
      Must 'npm ci (Worker)' (Invoke-Native 'npm' @('ci','--no-audit','--no-fund')) 'Check your internet connection.'
    }
    if (-not (Ensure-WranglerLogin)) { Stop-GoLive 'Wrangler sign-in did not finish.' 'Run FIX-FORM.bat again. When the browser tab opens, click Allow within two minutes.' }
  } finally { Pop-Location }
  Restore-WorkerToml $toml
  Update-WorkerMailConfig $toml
  Apply-InsightsBindings $toml

  Push-Location $wdir
  try {
    Must 'Worker deploy' (Invoke-WorkerDeploy) 'If it names a route or zone problem, run GO-LIVE.bat -From cloudflare. If it names the send_email binding, turn on Email Routing for tophcomm.systems (Cloudflare Dashboard > Email > Email Routing) and run this again.'
    Write-Ok 'Worker deployed with the Cloudflare mail binding'
  } finally { Pop-Location }

  Write-Info "Checking $FormsBase/health ..."
  $mail = $false
  for ($i = 0; $i -lt 10 -and -not $mail; $i++) {
    try {
      $x = Invoke-WebRequest -Uri "$FormsBase/health" -UseBasicParsing -TimeoutSec 15
      $o = ConvertFrom-Json -InputObject $x.Content
      if ($o.mail -eq $true) { $mail = $true }
    } catch { }
    if (-not $mail) { Start-Sleep -Seconds 6 }
  }
  if ($mail) { Write-Ok 'The Worker reports that mail is set up' } else { Write-Warn2 'The Worker did not report mail yet. Wait a minute and open the health address in a browser: it should show mail true.' }
  Write-Host ''
  Write-Host '  NOW TEST THE WEBSITE:' -ForegroundColor Green
  Write-Host '   1. Open https://tophcomm.systems/contact and send yourself a test message.'
  Write-Host '   2. It arrives in your Gmail inbox (check Spam once). The sender shows as forms@tophcomm.systems.'
  Write-Host '   3. If the page still says it could not send, the website may be an older build: run GO-LIVE.bat -Only github,deploy so it shows a short code in brackets.'
  Write-Host '      In the meantime press F12 > Network, send again, click the red submit line and read its Response.'
  Write-Host '      A code (check that no key is in what you copy) tells me what to fix:'
  Write-Host '        mail_unverified_inbox  Gmail is not a verified destination: Cloudflare Dashboard > Email > Email Routing > Destination addresses.'
  Write-Host '        mail_sender            Email Routing is not enabled on tophcomm.systems (Email > Email Routing > Enable).'
  Write-Host '        mail_not_set_up        the Worker has no mail settings: run FIX-FORM.bat again.'
  Write-Host '        spam_check             the human check failed: reload the page and try again.'
}

function Invoke-FixForm {
  Write-Phase 'FIX' 'Fix the website contact form'
  Write-Host '  The form fails because the Worker has no Resend key, so it cannot send the email.'
  Write-Host '  This adds your domain to Resend, creates its DNS records, redeploys the Worker, sets the key on it, and checks the result.'
  Write-Host '  It does not touch the website, GitHub or the domain settings.'
  if ($Plan) { Write-PlanLine 'ask for the Resend key and Cloudflare token; run the email phase; wrangler deploy; set RESEND_API_KEY; check /health reports mail true'; return }
  $toml = Join-Path $Root 'workers/contact-form/wrangler.toml'
  if (-not (Test-Path -LiteralPath $toml)) { Stop-GoLive 'The Worker folder was not found.' 'Run FIX-FORM.bat from inside the unzipped project folder.' }
  Write-Host ''
  Write-Host '  Two keys, typed once and never shown or saved:' -ForegroundColor Yellow
  Write-Host '   - Resend API key (starts with re_): resend.com > API Keys > Create API Key > Full access.'
  Write-Host '   - Cloudflare API token: My Profile > API Tokens > your token. If you did not copy it, press Roll and copy the new value.'
  Write-Host ''
  Write-Host '  First, sign in to Wrangler now, while you are at the keyboard:' -ForegroundColor Yellow
  $wdir = Join-Path $Root 'workers/contact-form'
  Push-Location $wdir
  try {
    if (-not (Test-Path -LiteralPath (Join-Path $wdir 'node_modules/.bin'))) {
      Must 'npm ci (Worker)' (Invoke-Native 'npm' @('ci','--no-audit','--no-fund')) 'Check your internet connection.'
    }
    if (-not (Ensure-WranglerLogin)) { Stop-GoLive 'Wrangler sign-in did not finish.' 'Run FIX-FORM.bat again. When the browser tab opens, click Allow within two minutes.' }
  } finally { Pop-Location }
  Ensure-ResendKey -Required
  [void](Ensure-CfToken)
  # wrangler.toml loses its Cloudflare values when a newer package is unzipped over the folder. Put them back from the account.
  if ((Get-Content -LiteralPath $toml -Raw) -match 'REPLACE_WITH_KV_NAMESPACE_ID') {
    Write-Host ''
    Write-Info 'wrangler.toml has lost its Cloudflare values (a newer package was probably unzipped over the folder).'
    Write-Info 'Restoring them from your Cloudflare account. It finds your existing KV namespace and Access app, and only creates one if it is missing.'
    $acctFix = [string](Get-State 'accountId' (Cfg 'cloudflareAccountId' ''))
    if ($acctFix -notmatch $RxAcct) { $acctFix = Ask-Valid 'Cloudflare Account ID (32 characters, in the dashboard address after dash.cloudflare.com/)' '' $RxAcct 'It is 32 letters and numbers.' }
    Set-State 'accountId' $acctFix
    $env:CLOUDFLARE_API_TOKEN = $script:CfToken; $env:CLOUDFLARE_ACCOUNT_ID = $acctFix
    try {
      $rf = Invoke-Native 'node' @('scripts/cloudflare-bootstrap.mjs','--restore-only','--write-wrangler')
      Must 'Restoring wrangler.toml from Cloudflare' $rf 'Read the error above. Usually a missing token permission (runbook step C3).'
    } finally { Remove-Item Env:CLOUDFLARE_API_TOKEN -ErrorAction SilentlyContinue; Remove-Item Env:CLOUDFLARE_ACCOUNT_ID -ErrorAction SilentlyContinue }
    if ((Get-Content -LiteralPath $toml -Raw) -match 'REPLACE_WITH_KV_NAMESPACE_ID') { [void](Restore-KvViaWrangler $toml) }
    if ((Get-Content -LiteralPath $toml -Raw) -match 'REPLACE_WITH_KV_NAMESPACE_ID') { Stop-GoLive 'wrangler.toml still has the KV placeholder after restoring.' 'Check that the Wrangler sign-in finished (click Allow within two minutes), or add Account > Workers KV Storage > Edit to the Cloudflare token (Edit it, do not Roll), then run the launcher again.' }
    Write-Ok 'wrangler.toml restored'
  }
  $script:ResendSkipped = $false

  # 1. domain and DNS records at Resend, waits for verification
  Phase-Email
  if (-not $script:ResendKey) { Stop-GoLive 'No Resend key is available.' 'Run FIX-FORM.bat again and paste the key.' }

  # 2. redeploy the Worker (ships the mail check) and set ONLY the mail key
  Push-Location $wdir
  try {
    Apply-InsightsBindings $toml
    Must 'Worker deploy' (Invoke-WorkerDeploy) 'If it names a route or zone problem, run GO-LIVE.bat -From cloudflare.'
    Write-Ok 'Worker deployed'
    $json = ConvertTo-Json -InputObject @{ RESEND_API_KEY = $script:ResendKey } -Compress
    $r = Invoke-Native 'npx' @('wrangler','secret','bulk') -Quiet -StdIn $json
    if ($r.Code -ne 0) { Stop-GoLive 'Setting the mail key on the Worker failed.' 'Set it by hand: cd workers\contact-form ; npx wrangler secret put RESEND_API_KEY' }
    Write-Ok 'Mail key set on the Worker (not shown)'
  } finally { Pop-Location }

  # 3. confirm the Worker now reports a mail key
  Write-Info "Checking $FormsBase/health ..."
  $mail = $false
  for ($i = 0; $i -lt 10 -and -not $mail; $i++) {
    try {
      $x = Invoke-WebRequest -Uri "$FormsBase/health" -UseBasicParsing -TimeoutSec 15
      $o = ConvertFrom-Json -InputObject $x.Content
      if ($o.mail -eq $true) { $mail = $true }
    } catch { }
    if (-not $mail) { Start-Sleep -Seconds 6 }
  }
  if ($mail) { Write-Ok 'The Worker reports that a mail key is set' } else { Write-Warn2 'The Worker did not report a mail key yet. Wait a minute and open the health address in a browser: it should show mail true.' }
  $mailOk = Test-MailPath
  Write-Host ''
  if ($mailOk) { Write-Host '  NOW TEST THE WEBSITE:' -ForegroundColor Green } else { Write-Host '  The mail path is NOT working yet. Fix the item above first, then test the website:' -ForegroundColor Yellow }
  Write-Host '   1. Open https://tophcomm.systems/contact and send yourself a test message.'
  Write-Host '   2. It goes from forms@tophcomm.systems to sales@tophcomm.systems, which forwards to your Gmail. Check the Spam folder too.'
  Write-Host '   3. If the page still says it could not send, note the code in brackets on the page, for example (code: spam_check), and send it to me with the lines above (check that no key is in them).'
  Write-Host ''
  Write-Host '  Tidy-up for later: once it works, create a second Resend key limited to Sending access for tophcomm.systems,'
  Write-Host '  set it with: cd workers\contact-form ; npx wrangler secret put RESEND_API_KEY   then delete the Full access key in Resend.'
}

function Add-GoogleVerification {
  # Search Console "Domain property" is proven by a TXT record on the apex. The value is public. This adds it once.
  $val = [string](Get-State 'googleTxt' (Cfg 'googleVerification' ''))
  if ($val -notmatch $RxGoogle) { $val = '' }
  Write-Host ''
  Write-Host '  GOOGLE SEARCH CONSOLE (optional, 3 minutes, free):' -ForegroundColor Yellow
  Write-Host '   1. A browser tab opens at Search Console. Choose Add property > Domain, and type tophcomm.systems'
  Write-Host '   2. Google shows a TXT record that starts with google-site-verification= . Copy that whole line.'
  Write-Host '   3. Paste it here (it is public, not a secret) and press Enter. Press Enter with nothing typed to skip.'
  Open-Page 'https://search.google.com/search-console/welcome'
  $in = Ask-Valid 'Google verification line' $val $RxGoogle 'It starts with google-site-verification= followed by a long string of letters, digits, - and _ . Press Enter to skip.' -Optional -Strip '["\x27\s]'
  if (-not $in) { Write-Info 'Skipped. You can add it later: run GROWTH-SETUP.bat again, or add the TXT record in Cloudflare DNS.'; return }
  if ($in -notmatch '^google-site-verification=') { $in = 'google-site-verification=' + $in }
  Set-State 'googleTxt' $in
  if (-not $script:CfToken) { if (-not (Ensure-CfToken -Soft)) { Write-Warn2 'No Cloudflare token, so the TXT record was not added. Add it in Cloudflare DNS: type TXT, name @, content = the line you copied.'; return } }
  $zone = Get-ZoneId
  if (-not $zone) { Write-Warn2 'The zone was not found, so the TXT record was not added.'; return }
  $have = @(Cf 'GET' "/zones/$($zone.id)/dns_records?type=TXT&name=$Domain&per_page=100" -AllowFail)
  $dup = @($have | Where-Object { $_ -and ("$($_.content)" -like "*$in*") })
  if ($dup.Count -gt 0) { Write-Ok 'The Google verification record is already in DNS'; return }
  $r = Cf 'POST' "/zones/$($zone.id)/dns_records" @{ type = 'TXT'; name = $Domain; content = $in; ttl = 3600 } -AllowFail
  if ($r) { Write-Ok 'Google verification TXT record added. Go back to Search Console and press Verify (it can take a few minutes).' }
  else { Write-Warn2 'Cloudflare did not let this token add the TXT record (it needs Zone > DNS > Edit). Add it by hand: Cloudflare DNS > Add record > TXT, name @, content = the line you copied.' }
}

function Test-GrowthLive {
  Write-Info 'Checking follow-up emails, the unsubscribe page and the search files ...'
  $h = Invoke-Http 'GET' "$FormsBase/health"
  if ($h.Code -eq 200 -and $h.Json -and $h.Json.followups -eq $true) {
    Write-Ok 'The Worker reports follow-up emails: ready (switch them on in Console > Follow-ups)'
    [void]$script:Results.Add('PASS  Follow-ups ready')
  } else {
    Write-Warn2 'The Worker does not report follow-up emails as ready. It needs the Resend key, the sender address and the hash salt. Run GROWTH-SETUP.bat again and paste the Resend key when asked.'
  }
  $u = Invoke-Http 'GET' "$FormsBase/api/unsub?e=x&t=y"
  if ($u.Code -ge 200 -and $u.Code -lt 500 -and ([string]$u.Text) -match 'not valid') { Write-Ok 'The unsubscribe page is live and refuses a made-up link'; [void]$script:Results.Add('PASS  Unsubscribe route') }
  else { Write-Warn2 ("The unsubscribe page did not answer as expected (HTTP " + $u.Code + "). Run GROWTH-SETUP.bat again so the Worker has the newest code.") }
  $key = '26568ed0e6d41e9e6b6b30d5edc7f38c'
  [void](Test-Url 'IndexNow key file' "$SiteBase/$key.txt" @(200) { param($b) ([string]$b).Trim() -eq '26568ed0e6d41e9e6b6b30d5edc7f38c' } -WarnOnly)
  [void](Test-Url 'llms.txt (a plain summary for AI assistants)' "$SiteBase/llms.txt" @(200) { param($b) $b -match 'Tophcomm' } -WarnOnly)
  [void](Test-Url 'Unsubscribe wording is on the Privacy page' "$SiteBase/privacy/" @(200) { param($b) $b -match 'Follow-up emails' } -WarnOnly)
}

function Get-PrChecks([string]$repoFull, [string]$num) {
  # Counts a pull request's checks: Pass, Fail, Pending. Unknown = the call or the JSON could not be read.
  $res = [pscustomobject]@{ Pass = 0; Fail = 0; Pending = 0; Total = 0; Unknown = $false; FailNames = '' }
  $r = Invoke-Native 'gh' @('pr','checks',$num,'--repo',$repoFull,'--json','name,bucket') -Quiet
  $txt = ([string]$r.Out).Trim()
  if ($txt.IndexOf('[') -lt 0) { $res.Unknown = $true; return $res }
  try {
    $obj = ConvertFrom-Json -InputObject $txt.Substring($txt.IndexOf('['))
    $names = New-Object System.Collections.ArrayList
    foreach ($c in $obj) {
      $res.Total++
      $b = [string]$c.bucket
      if ($b -eq 'pass' -or $b -eq 'skipping') { $res.Pass++ }
      elseif ($b -eq 'fail' -or $b -eq 'cancel') { $res.Fail++; [void]$names.Add([string]$c.name) }
      else { $res.Pending++ }
    }
    $res.FailNames = ($names -join ', ')
  } catch { $res.Unknown = $true }
  return $res
}

function Get-PrHead([string]$repoFull, [string]$num) {
  # The pull request's current commit and state. Results shown before this commit changes belong to the OLD commit.
  $res = [pscustomobject]@{ Sha = ''; State = '' }
  $r = Invoke-Native 'gh' @('pr','view',$num,'--repo',$repoFull,'--json','headRefOid,state') -Quiet
  $t = ([string]$r.Out).Trim()
  if ($t.IndexOf('{') -ge 0) {
    try { $o = ConvertFrom-Json -InputObject $t.Substring($t.IndexOf('{')); $res.Sha = [string]$o.headRefOid; $res.State = [string]$o.state } catch { }
  }
  return $res
}

function Get-PinnedActionMajor([string]$action) {
  # Reads lines like "uses: owner/repo@<sha> # v3.27.5" in .github/workflows and returns the highest pinned major, or -1.
  $best = -1
  $wfdir = Join-Path $Root '.github/workflows'
  if (-not (Test-Path -LiteralPath $wfdir)) { return $best }
  foreach ($wf in @(Get-ChildItem -LiteralPath $wfdir -Filter '*.yml' -ErrorAction SilentlyContinue)) {
    foreach ($ln in @(Get-Content -LiteralPath $wf.FullName -ErrorAction SilentlyContinue)) {
      $mm = [regex]::Match([string]$ln, ('uses:\s*' + [regex]::Escape($action) + '@\S+\s+#\s*v?(\d+)'))
      if ($mm.Success) { $pv = [int]$mm.Groups[1].Value; if ($pv -gt $best) { $best = $pv } }
    }
  }
  return $best
}

function Test-MajorBump([string]$title) {
  # "Bump vite from 5.4.21 to 8.4.4 in ..." -> true when the first number goes up.
  $m = [regex]::Match($title, 'from v?(\d+)\S* to v?(\d+)')
  if (-not $m.Success) { return $false }
  return ([int64]$m.Groups[2].Value -gt [int64]$m.Groups[1].Value)
}

function Save-PrFailedLogs([string]$repoFull, $pr) {
  # Saves and explains the red runs of a pull request's CURRENT commit: the failing step names and the first error-looking lines.
  $n = [string]$pr.number
  $sha = ''
  $hv = Invoke-Native 'gh' @('pr','view',$n,'--repo',$repoFull,'--json','headRefOid','--jq','.headRefOid') -Quiet
  if ($hv.Code -eq 0) { $sha = ([string]$hv.Out).Trim() }
  $rl = $null
  if ($sha -match '^[0-9a-f]{7,40}$') { $rl = Invoke-Native 'gh' @('run','list','--repo',$repoFull,'--commit',$sha,'--status','failure','--limit','6','--json','databaseId,name') -Quiet }
  if ($null -eq $rl -or ([string]$rl.Out).IndexOf('[') -lt 0) { $rl = Invoke-Native 'gh' @('run','list','--repo',$repoFull,'--branch',[string]$pr.headRefName,'--status','failure','--limit','4','--json','databaseId,name') -Quiet }
  $txt = ([string]$rl.Out).Trim()
  if ($txt.IndexOf('[') -lt 0) { Write-Info '   (no failed runs could be listed)'; return }
  try { New-Item -ItemType Directory -Force -Path $LogDir | Out-Null } catch { }
  $seen = @{}
  try {
    $runs = ConvertFrom-Json -InputObject $txt.Substring($txt.IndexOf('['))
    $any = $false
    foreach ($ru in $runs) {
      $nm = [string]$ru.name
      if ($seen.ContainsKey($nm)) { continue }
      $seen[$nm] = $true
      $any = $true
      $lg = Invoke-Native 'gh' @('run','view',[string]$ru.databaseId,'--repo',$repoFull,'--log-failed') -Quiet
      $lines = @(([string]$lg.Out) -split "`n")
      $steps = New-Object System.Collections.ArrayList
      foreach ($l in $lines) {
        $cols = ([string]$l) -split "`t"
        if ($cols.Count -ge 3 -and $cols[1] -ne 'UNKNOWN STEP' -and -not $steps.Contains($cols[1])) { [void]$steps.Add($cols[1]) }
      }
      $errs = @($lines | Where-Object { $_ -match '##\[error\]|error TS\d+|Error:|ERR!|\bFAIL\b|Cannot find|Assertion failed|QA FAILED|Unexpected|Resource not accessible' } | Select-Object -First 12)
      $safe = ($nm -replace '[^A-Za-z0-9]+','-').Trim('-')
      $ciLog = Join-Path $LogDir ("ci-pr{0}-{1}.txt" -f $n, $safe)
      try { Set-Content -LiteralPath $ciLog -Value ($lines | Select-Object -Last 600) -Encoding ASCII } catch { }
      Write-Host ("   --- {0}" -f $nm) -ForegroundColor Yellow
      if ($steps.Count -gt 0) { Write-Host ("   failing step: {0}" -f ($steps -join ' | ')) -ForegroundColor Yellow }
      if ($errs.Count -eq 0) { $errs = @($lines | Select-Object -Last 8) }
      foreach ($l in $errs) { $t = ([string]$l).Trim(); if ($t.Length -gt 210) { $t = $t.Substring(0,210) }; Write-Host ("   " + $t) -ForegroundColor DarkGray }
      Write-Host ("   (full text saved to {0})" -f $ciLog) -ForegroundColor DarkGray
    }
    if (-not $any) { Write-Info '   (no failed runs for the current commit)' }
  } catch { Write-Info '   (the failed logs could not be read)' }
}

function Invoke-FixCi {
  Write-Phase 'CI' 'Fix the red GitHub checks on the update pull requests'
  Write-Host '  This does, in order:'
  Write-Host '    1. Publishes the corrected check settings (Lighthouse, CodeQL, Dependabot) to GitHub.'
  Write-Host '    2. Closes every major-version upgrade proposal (done by hand, one at a time, after testing). Security fixes are kept.'
  Write-Host '    3. Asks Dependabot to recreate the other open proposals so they run on the corrected settings.'
  Write-Host '    4. Waits for their checks. For any that are still red it saves the exact failing lines to go-live-logs and prints them.'
  Write-Host '  The live website does not change. GitHub may ask you to sign in once. It takes about 15 minutes, and is safe to repeat.'
  if ($Plan) { Write-PlanLine 'preflight; inputs; github publish; close major-version PRs (keep security ones); dependabot recreate; wait for checks; save the failing logs'; return }
  Phase-Preflight
  Phase-Inputs
  Phase-GitHub
  $owner = Get-State 'owner'; $repo = Get-State 'repo'; $full = "$owner/$repo"

  $list = Invoke-Native 'gh' @('pr','list','--repo',$full,'--state','open','--author','app/dependabot','--limit','50','--json','number,title,headRefName,labels') -Quiet
  if ($list.Code -ne 0) { Write-Warn2 ('Could not list the open pull requests: ' + $list.Out); return }
  $prs = New-Object System.Collections.ArrayList
  try { $obj = ConvertFrom-Json -InputObject ([string]$list.Out); foreach ($x in $obj) { [void]$prs.Add($x) } } catch { }
  if ($prs.Count -eq 0) {
    Write-Ok 'There are no open Dependabot pull requests right now, so there is nothing red to clean up.'
    Write-Info 'Dependabot opens new ones on its weekly schedule. They will run on the corrected settings.'
    return
  }
  Write-Info ("{0} open Dependabot pull request(s)." -f $prs.Count)

  $keep = New-Object System.Collections.ArrayList
  $closed = 0
  foreach ($pr in $prs) {
    $num = [string]$pr.number; $title = [string]$pr.title; $hb = [string]$pr.headRefName
    $isSecurity = $false
    foreach ($lb in @($pr.labels)) { if ([string]$lb.name -eq 'security') { $isSecurity = $true } }
    $isMajor = Test-MajorBump $title
    if (-not $isMajor) {
      # GitHub Actions pinned by commit hash are titled with hashes, so read the target version from the branch and compare it with our pin.
      $am = [regex]::Match($hb, '^dependabot/github_actions/(.+)-(\d+)[\d.]*$')
      if ($am.Success) { $pm = Get-PinnedActionMajor $am.Groups[1].Value; if ($pm -ge 0 -and [int]$am.Groups[2].Value -gt $pm) { $isMajor = $true } }
    }
    if ($isMajor -and -not $isSecurity) {
      $cl = Invoke-Native 'gh' @('pr','close',$num,'--repo',$full,'--delete-branch','--comment','Closed: this is a major-version upgrade. Those are done by hand, one at a time, after the site and installers are tested. Dependabot will not propose major versions again.') -Quiet
      if ($cl.Code -eq 0) { $closed++; Write-Ok ("Closed PR {0}: {1}" -f $num, $title) } else { Write-Warn2 ("Could not close PR {0}: {1}" -f $num, $cl.Out) }
    } else {
      [void]$keep.Add($pr)
      if ($isSecurity) { Write-Info ("Kept PR {0} (security fix): {1}" -f $num, $title) }
    }
  }
  Write-Info ("{0} major-version proposal(s) closed, {1} kept." -f $closed, $keep.Count)
  if ($keep.Count -eq 0) { Write-Ok 'Nothing else is open.'; return }

  # Remember each pull request's current commit, ask Dependabot to recreate it, then wait until that commit CHANGES.
  # Check results shown before that belong to the old commit and must not be read as the answer.
  $before = @{}
  foreach ($pr in $keep) {
    $num = [string]$pr.number
    $before[$num] = (Get-PrHead $full $num).Sha
    $cm = Invoke-Native 'gh' @('pr','comment',$num,'--repo',$full,'--body','@dependabot recreate') -Quiet
    if ($cm.Code -eq 0) { Write-Ok ("Asked Dependabot to recreate PR {0}: {1}" -f $num, $pr.title) } else { Write-Warn2 ("Could not comment on PR {0}: {1}" -f $num, $cm.Out) }
  }

  Write-Info 'Waiting for Dependabot to push the recreated branches (up to 12 minutes). Leave this window open.'
  $changed = @{}
  $dl = (Get-Date).AddMinutes(12)
  while ($true) {
    $left = 0
    foreach ($pr in $keep) {
      $num = [string]$pr.number
      if ($changed.ContainsKey($num)) { continue }
      $hd = Get-PrHead $full $num
      if ($hd.State -ne '' -and $hd.State -ne 'OPEN') { $changed[$num] = 'closed'; continue }
      if ($hd.Sha -ne '' -and $before[$num] -ne '' -and $hd.Sha -ne $before[$num]) { $changed[$num] = 'new' } else { $left++ }
    }
    if ($left -eq 0 -or (Get-Date) -gt $dl) { break }
    Write-Info ("   still waiting for Dependabot on {0} pull request(s)..." -f $left)
    Start-Sleep -Seconds 20
  }

  Write-Info 'Waiting for the new checks (up to 15 minutes).'
  $deadline = (Get-Date).AddMinutes(15)
  $last = @{}
  $watch = New-Object System.Collections.ArrayList
  foreach ($pr in $keep) { if ($changed[[string]$pr.number] -eq 'new') { [void]$watch.Add($pr) } }
  while ($watch.Count -gt 0) {
    $pending = 0
    foreach ($pr in $watch) { $ck = Get-PrChecks $full ([string]$pr.number); $last[[string]$pr.number] = $ck; if ($ck.Total -eq 0 -or $ck.Pending -gt 0) { $pending++ } }
    if ($pending -eq 0 -or (Get-Date) -gt $deadline) { break }
    Write-Info ("   {0} pull request(s) still have checks running..." -f $pending)
    Start-Sleep -Seconds 30
  }

  $red = 0; $stale = 0
  foreach ($pr in $keep) {
    $num = [string]$pr.number; $ck = $last[$num]
    if ($changed[$num] -eq 'closed') { Write-Info ("PR {0} was closed in the meantime." -f $num); continue }
    if ($changed[$num] -ne 'new') {
      $hd = Get-PrHead $full $num
      if ($hd.State -ne '' -and $hd.State -ne 'OPEN') { Write-Info ("PR {0} is {1} now. Dependabot closed it, most likely because a newer grouped proposal replaced it. Nothing to do." -f $num, $hd.State.ToLower()); continue }
      $stale++
      Write-Warn2 ("PR {0}: Dependabot did not update the branch in 12 minutes, so the red marks on GitHub are from its OLD commit. Open it and comment @dependabot rebase, or close it." -f $num)
      continue
    }
    if ($null -eq $ck -or $ck.Unknown) { Write-Warn2 ("#{0}: the checks could not be read. Open the pull request on GitHub." -f $num); continue }
    if ($ck.Fail -gt 0) {
      $red++
      Write-Warn2 ("#{0} still has {1} red check(s): {2}" -f $num, $ck.Fail, $ck.FailNames)
      Save-PrFailedLogs $full $pr
    } elseif ($ck.Pending -gt 0) {
      Write-Warn2 ("#{0}: {1} check(s) were still running when the wait ended. Look again in a few minutes." -f $num, $ck.Pending)
    } else {
      Write-Ok ("#{0} is green ({1} checks passed)" -f $num, $ck.Pass)
    }
  }
  Write-Host ''
  if ($red -eq 0 -and $stale -eq 0) { Write-Host '  CI FIX: no red pull request checks remain.' -ForegroundColor Green }
  elseif ($red -eq 0) { Write-Host ("  CI FIX: {0} pull request(s) were not refreshed by Dependabot yet. Run FIX-CI.bat again in 10 minutes." -f $stale) -ForegroundColor Yellow }
  else { Write-Host ("  CI FIX: {0} pull request(s) still red. The failing lines are printed above and saved in the go-live-logs folder. Send me those lines." -f $red) -ForegroundColor Yellow }
}

function Invoke-Growth {
  Write-Phase 'GROW' 'Turn on auto-replies, follow-up emails and search visibility'
  Write-Host '  This does, in order:'
  Write-Host '    1. Worker + database + AI: deploys the newest Worker (follow-ups, auto-reply, booking confirmations).'
  Write-Host '    2. Resend: adds tophcomm.systems, creates its DNS records, waits for verification, sets the key on the Worker.'
  Write-Host '    3. Google Search Console (optional): adds the verification TXT record for you.'
  Write-Host '    4. GitHub + site deploy: publishes the new pages, share buttons, opt-in boxes, llms.txt and the IndexNow key.'
  Write-Host '    5. Live checks, then a short list of what is still yours (console switch-on, Search Console, social replies).'
  Write-Host '  You click Allow once in the Wrangler tab (within two minutes) and paste the Resend key once at a hidden prompt.'
  Write-Host '  Nothing is emailed to visitors until YOU switch Follow-ups on in the console. It is off by default.'
  if ($Plan) { Write-PlanLine 'preflight; AddAi chain; Resend key, domain, DNS, secret; optional Google TXT; inputs; github; deploy; growth live checks; checks'; return }
  Phase-Preflight
  Invoke-AddAi -Chain

  $toml = Join-Path $Root 'workers/contact-form/wrangler.toml'
  $wdir = Join-Path $Root 'workers/contact-form'
  Write-Host ''
  Write-Host '  RESEND (sends the instant replies and follow-up emails to visitors):' -ForegroundColor Yellow
  Write-Host '   resend.com > API Keys > Create API Key > Full access. Copy it with the copy button, paste once, press Enter.'
  Write-Host '   The free plan is enough (100 emails a day). Press Enter with nothing typed to skip it and add it later.'
  Ensure-ResendKey
  Phase-Email
  if ($script:ResendKey) {
    Push-Location $wdir
    try {
      $json = ConvertTo-Json -InputObject @{ RESEND_API_KEY = $script:ResendKey } -Compress
      $r = Invoke-Native 'npx' @('wrangler','secret','bulk') -Quiet -StdIn $json
      if ($r.Code -ne 0) { Stop-GoLive 'Setting the mail key on the Worker failed.' 'Set it by hand: cd workers\contact-form ; npx wrangler secret put RESEND_API_KEY' }
      Write-Ok 'Mail key set on the Worker (not shown)'
    } finally { Pop-Location }
  } else {
    Write-Warn2 'No Resend key, so follow-up emails and auto-replies stay unavailable. Everything else carries on. Run GROWTH-SETUP.bat again when you have the key.'
  }

  Add-GoogleVerification

  Phase-Inputs
  Phase-GitHub
  Phase-Deploy
  Test-GrowthLive
  Phase-Checks
  Write-Host ''
  Write-Host '  GROWTH: WHAT TO DO NEXT (in this order):' -ForegroundColor Green
  Write-Host "   1. Open $SiteBase/console > Follow-ups: press Send me a test on each message, read them, then switch Follow-ups on."
  Write-Host "   2. Console > Growth: add your real search targets, press Add to draft, then Publish. Press Ping search engines once after publishing."
  Write-Host '   3. Search Console: press Verify, then Sitemaps > add sitemap.xml. Bing Webmaster Tools > Import from Google Search Console.'
  Write-Host '   4. Console > Site: add every social profile you really have, then Publish. Use the Growth tab to make tagged links for each network.'
  Write-Host '   5. Facebook, Messenger and WhatsApp replies: follow docs/SOCIAL-REPLIES.md (about 15 minutes, no code).'
  Write-Host '   6. Read docs/SEO-PLAYBOOK.md: the weekly routine that actually moves rankings.'
}
function Invoke-SetupAll {
  Write-Phase 'ALL' 'One-click setup: AI employee, analytics, website deploy and live checks'
  Write-Host '  Order: tools check > Worker, database and AI > GitHub push > site deploy > end-to-end test of Toph > live checks.'
  Write-Host '  You click Allow once in the Wrangler browser tab. GitHub may ask you to sign in if you are not already.'
  Phase-Preflight
  Invoke-AddAi -Chain
  Phase-Inputs
  Phase-GitHub
  Phase-Deploy
  Phase-Checks
}

# ================================================================== MAIN
$map = @{
  preflight = ${function:Phase-Preflight}; verify = ${function:Phase-Verify}; inputs = ${function:Phase-Inputs}
  github = ${function:Phase-GitHub}; cloudflare = ${function:Phase-Cloudflare}; email = ${function:Phase-Email}
  headers = ${function:Phase-Headers}; worker = ${function:Phase-Worker}; vars = ${function:Phase-Vars}
  deploy = ${function:Phase-Deploy}; domain = ${function:Phase-Domain}; checks = ${function:Phase-Checks}
}
$exit = 0
try {
  Write-Host ''
  Write-Host '  Tophcomm Systems | FS Softwares   -   go-live' -ForegroundColor Cyan
  Write-Host "  Project folder: $Root"
  if ($Plan) { Write-Host '  PLAN MODE: nothing will be changed.' -ForegroundColor Magenta }
  foreach ($onlyName in @($Only -split '[,; ]+' | Where-Object { $_ })) {
    if ($Phases -notcontains $onlyName) { Stop-GoLive "Unknown phase '$onlyName'." ("Use one of: " + ($Phases -join ', ')) }
  }
  Sync-SelfScript
  if ($FixCi) { Invoke-FixCi } elseif ($Growth) { Invoke-Growth } elseif ($SetupAll) { Invoke-SetupAll } elseif ($AddAi) { Invoke-AddAi } elseif ($FixFormResend) { Invoke-FixForm } elseif ($FixForm) { Invoke-FixFormRouting } else {
    Show-Board
    Collect-Secrets
    foreach ($p in $Phases) {
      if ($p -eq 'inputs' -or (Should-Run $p)) { & $map[$p] } else { Skip-Note $p }
    }
  }
} catch {
  if ($_.Exception.Message -ne 'GOLIVE_STOP') { Write-Host ''; Write-Bad ("Unexpected error: " + $_.Exception.Message); Write-Host '  Send me this window text (the log is in go-live-logs) and I will fix it.' -ForegroundColor Yellow }
  $exit = 1
} finally {
  $script:CfToken = ''; $script:ResendKey = ''
  try { Stop-Transcript | Out-Null } catch { }
}
exit $exit
