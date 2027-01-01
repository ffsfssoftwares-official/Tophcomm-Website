#!/usr/bin/env node
// Static guard rails for the one-click go-live (GO-LIVE.bat + go-live/go-live.ps1). They cannot run PowerShell,
// so they catch the mistakes that break a Windows batch file: wrong line endings, non-ASCII, drift between the .bat
// and the .ps1, unbalanced brackets, a phase without a function, secrets in the source, and secrets going to disk.
import { readFileSync } from "node:fs";
let fails = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${n}${!ok && d ? "  | " + d : ""}`); if (!ok) fails++; };

const bat = readFileSync("GO-LIVE.bat", "latin1");
const ps = readFileSync("go-live/go-live.ps1", "utf8");
const MARK = "::PS-BEGIN";

check("GO-LIVE.bat is ASCII only", !/[^\x00-\x7F]/.test(bat));
{
  const fix = ps.slice(ps.indexOf("function Invoke-FixForm"));
  check("FIX-FORM restores a reset wrangler.toml from the Cloudflare account instead of stopping", /Restoring wrangler\.toml from Cloudflare/.test(fix) && /cloudflare-bootstrap\.mjs','--restore-only','--write-wrangler'/.test(fix));
  check("FIX-FORM no longer stops on the KV placeholder before asking for the token", fix.indexOf("wrangler.toml still has the KV placeholder.' 'Run GO-LIVE.bat first") === -1);
  check("FIX-FORM restores wrangler.toml only after the token is accepted", fix.indexOf("Ensure-CfToken") > -1 && fix.indexOf("Ensure-CfToken") < fix.indexOf("Restoring wrangler.toml from Cloudflare"));
  check("FIX-FORM still refuses to deploy if the placeholder survives the restore", /still has the KV placeholder after restoring/.test(fix));
}
{
  const mp = ps.slice(ps.indexOf("function Test-MailPath"), ps.indexOf("function Invoke-FixForm"));
  check("FIX-FORM checks the Resend domain status and sends a real test email itself", /\/domains/.test(mp) && /\/emails/.test(mp) && /verified/.test(mp) && /Tophcomm mail test/.test(mp));
  check("the mail test never prints the key", !/Write-(Host|Info|Ok|Bad)[^\n]*ResendKey/.test(mp));
  check("FIX-FORM runs the mail test after the health check", ps.indexOf("$mailOk = Test-MailPath") > ps.indexOf("Checking $FormsBase/health"));
}
{
  const rk = ps.slice(ps.indexOf("function Test-ResendKeyLive"), ps.indexOf("function Phase-Email") > 0 ? ps.indexOf("function Ensure-ResendKey") + 2600 : undefined);
  check("a pasted Resend key is checked with Resend before it is used", /function Test-ResendKeyLive/.test(ps) && /Test-ResendKeyLive \$k/.test(ps));
  check("an invalid Resend key is refused with guidance and asks again", /Resend says this key is invalid/.test(ps) && /Full access > Add/.test(ps));
  check("the form fix refuses a send-only Resend key", /needs a Full access key/.test(ps));
  check("the key check never prints the key", !/Write-(Host|Info|Ok|Bad|Warn2)[^\n]*\$k\b(?!\.Length)/.test(rk));
}
check("a key pasted twice in a row is reduced to one copy for Resend and Cloudflare", /function Remove-DoublePaste/.test(ps) && /\$k = Remove-DoublePaste \$k/.test(ps) && /\$tok = Remove-DoublePaste \$tok/.test(ps));
check("a rejected Resend key reports its length (never its value) and warns about double pasting", /characters pasted\)\. The usual reasons/.test(ps) && /Ctrl\+V or a right-click, not both/.test(ps));
check("a missing or deleted Resend key opens the Resend page and explains how to make a new one", /Open-Page 'https:\/\/resend\.com\/api-keys'/.test(ps) && /make a NEW key in Resend/.test(ps) && /function Open-Page/.test(ps));
check("no unverified claim about the length of a Resend key", !/about 40/.test(ps));
check("pasting the same rejected key again is recognised without printing it, and the user is told to copy the new one", /function Get-TextHash/.test(ps) && /very same key as the last try/.test(ps) && /press Enter here to paste it/.test(ps) && !/Write-(Host|Info|Ok|Bad|Warn2)[^\n]*\$h\b/.test(ps.slice(ps.indexOf("function Ensure-ResendKey"), ps.indexOf("function Ensure-ResendKey") + 4000)));
check("go-live.ps1 is ASCII only", !/[^\x00-\x7F]/.test(ps));
check("-Only runs just the named phases (for example email,worker) and rejects unknown names", /\[string\]\$Only = ''/.test(ps) && /if \(\$Only\) \{ return \(@\(\$Only -split/.test(ps) && /Unknown phase '\$onlyName'/.test(ps));
check("no function assigns a local variable named like a script-level one (PowerShell names are case-insensitive and callees see the caller's locals)", !/^[ \t]+\$(state|config|domain|root|phases|results|logdir|statefile|configfile|yes|plan|force|from)[ \t]*(=|\+=)/im.test(ps));
check("old web records from the previous host are found and replaced, never touching other records", /function Get-StaleWebRecords/.test(ps) && /function Repair-StaleWebRecords/.test(ps) && /Repair-StaleWebRecords \$zid \$owner/.test(ps) && /\$isApex -or \$isWww/.test(ps) && /Confirm-Step 'Replace them/.test(ps));
check("the domain can be taken over from an old GitHub account by verification (TXT added for you)", /function Invoke-PagesDomainVerification/.test(ps) && /_github-pages-challenge-/.test(ps) && /settings\/pages/.test(ps) && /Invoke-PagesDomainVerification \$owner \$zid/.test(ps) && /\$null -ne \$script:PagesCname/.test(ps));
check("the certificate wait diagnoses itself (GitHub pages/health, resolvers, Cloudflare records), re-adds the domain, and names the likely cause", /function Show-PagesDiagnosis/.test(ps) && /pages\/health/.test(ps) && /Resolve-DnsName/.test(ps) && /cname=null/.test(ps) && /Most likely cause/.test(ps) && /Show-PagesDiagnosis \$full \$zid/.test(ps));
check("the Actions run list is unrolled (Windows PowerShell 5.1 returns a JSON array as one object)", /ConvertFrom-Json -InputObject[^\n]*foreach \(\$x in \$parsed\)/.test(ps) && !/@\(\$j \| ConvertFrom-Json\)/.test(ps));
check("Wrangler sign-in explains the 2-minute window, retries, prints a link on try 2, and is attempted early", /function Ensure-WranglerLogin/.test(ps) && /--browser=false/.test(ps) && /\$try -le 3/.test(ps) && /Ensure-WranglerLogin\)\)\s*\{ Stop-GoLive/.test(ps) && /sign in to Wrangler now/.test(ps));
check("interactive commands print to the window and never leak into return values", /& \$Exe @Arguments \| Out-Host/.test(ps));
check("keys are collected once up front when Cloudflare is already done", /function Collect-Secrets[\s\S]*?pending -contains 'cloudflare'[\s\S]*?Ensure-CfToken[\s\S]*?Ensure-ResendKey/.test(ps) && /Show-Board\s*\n\s*Collect-Secrets/.test(ps));
check("Resend key is format-checked (re_) and never asked twice after a skip", /\^re_\[A-Za-z0-9_\]\{16,\}\$/.test(ps) && /ResendSkipped/.test(ps));
check("the Turnstile secret is created by API and never printed", /rotate_secret/.test(ps) && !/Write-(Host|Info|Ok)[^\n]*\$ts\b/.test(ps));
check("DNSSEC and email-routing verification are detected, not just listed", /\/dnssec/.test(ps) && /email\/routing\/addresses/.test(ps) && /NEXT-STEPS\.txt/.test(ps));
check("yes/no and pause prompts are hidden (a pasted key is never shown)", ps.split("\n").filter((l) => /Read-Host/.test(l) && !/AsSecureString/.test(l) && !/^\s*#/.test(l)).length === 1, "only Ask may echo");
check("Read-Hidden ignores key-shaped input", /function Read-Hidden[\s\S]*?Length -ge 30[\s\S]*?return ''/.test(ps));
// Folder-path guard: cmd shims break on & ^ % ! ( ) and are fragile with spaces. The same pattern is applied here in JS.
const safeSrc = (ps.match(/^\$SafePath = '(.*)'$/m) || [])[1];
const safe = safeSrc ? new RegExp(safeSrc) : null;
check("go-live.ps1 defines the safe-path pattern", !!safe);
if (safe) {
  for (const ok of ["C:\\tophcomm-systems", "D:\\work\\tophcomm_systems-1.0", "C:\\Users\\FFS\\Desktop\\tophcomm-systems"]) check(`safe path accepted: ${ok}`, safe.test(ok));
  for (const bad of ["C:\\Users\\FFS\\Desktop\\Web & Engine\\tophcomm-systems", "C:\\Users\\FFS\\My Projects\\site", "C:\\a(b)\\site", "C:\\100%\\site", "C:\\a^b\\site", "C:\\a!b\\site", "\\\\server\\share\\site", "tophcomm-systems"]) check(`unsafe path refused: ${bad}`, !safe.test(bad));
}
check("the path guard runs before Set-Location and exits without changing anything", ps.indexOf("$Root -notmatch $SafePath") > 0 && ps.indexOf("$Root -notmatch $SafePath") < ps.indexOf("Set-Location -LiteralPath $Root") && /\$SafePath\) \{[\s\S]*?exit 2\n\}/.test(ps));
check("GO-LIVE.bat uses CRLF line endings only", !/(^|[^\r])\n/.test(bat));
const idx = bat.indexOf(MARK + "\r\n");
check("GO-LIVE.bat has exactly one marker line", idx > 0 && bat.indexOf(MARK, idx + 1) === -1);
const embedded = bat.slice(idx + MARK.length + 2).replace(/\r\n/g, "\n");
check("the PowerShell inside GO-LIVE.bat is identical to go-live/go-live.ps1 (run: node scripts/make-go-live.mjs)", embedded === ps.replace(/\r\n/g, "\n"));
const launcher = bat.slice(0, idx);
check("launcher exits before the embedded script (cmd never reads it)", /exit \/b %RC%\r\n(::MJS-BEGIN[\s\S]*::MJS-END\r\n)?$/.test(launcher));
const cmdLine = launcher.split("\r\n").find((l) => l.startsWith("powershell "));
check("powershell command line is under cmd's 8191 character limit", !!cmdLine && cmdLine.length < 4000, `${cmdLine?.length}`);
check("marker is found at run time with an offset that skips the marker line", /IndexOf\('::PS'\+'-BEGIN'\)/.test(launcher) && /Substring\(\$i\+10\)/.test(launcher) && MARK.length === 10);

// PowerShell source sanity
const stripped = ps.replace(/<#[\s\S]*?#>/g, "").split("\n").map((l) => l.replace(/(^|\s)#.*$/, "")).join("\n").replace(/'(?:[^']|'')*'/g, "''").replace(/"(?:[^"`]|`.)*"/g, '""');
const count = (c) => (stripped.match(new RegExp("\\" + c, "g")) || []).length;
check("braces are balanced", count("{") === count("}"), `${count("{")} vs ${count("}")}`);
check("parentheses are balanced", count("(") === count(")"), `${count("(")} vs ${count(")")}`);
const phases = (ps.match(/\$Phases\s*=\s*@\(([^)]*)\)/)[1].match(/'(\w+)'/g) || []).map((s) => s.slice(1, -1));
check("12 phases are declared", phases.length === 12, phases.join(","));
for (const p of phases) {
  const fn = "Phase-" + p[0].toUpperCase() + p.slice(1);
  check(`phase '${p}' has function ${fn} and a map entry`, new RegExp(`function ${fn}\\b`, "i").test(ps) && new RegExp(`${p} = \\$\\{function:${fn}\\}`, "i").test(ps));
}
check("script has no ternary operator, null-coalescing or && (not valid in Windows PowerShell 5.1)", !/\?\s*[^\s].*\s:\s/.test(stripped.split("\n").filter((l) => /\$\w+\s*=\s*\(.*\)\s*\?/.test(l)).join("\n")) && !/\?\?/.test(stripped) && !/&&/.test(stripped));

// secrets
check("no secret-shaped strings in the source", !/(re_[A-Za-z0-9]{20,}|sk_live_|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN)/.test(ps));
check("the batch file refreshes a stale go-live.ps1 before the script tests (only that one file)", /Sync-SelfScript\n\s*Must 'Script tests'/.test(ps) && /\$syncTarget = Join-Path \$Root 'go-live\\go-live\.ps1'/.test(ps));
check("browser tests run against a not-live build (the live build is only for the build and security checks)", /Test build \(not-live\)[\s\S]*?playwright[\s\S]*?test:e2e/.test(ps) && ps.indexOf("Test build (not-live)") > ps.indexOf("Production build"));
// typed answers are validated; the same patterns are applied here to the exact mistakes a real run made
const rxOf = (n) => { const m = ps.match(new RegExp("^\\$" + n + "\\s*=\\s*'(.*)'$", "m")); return m ? new RegExp(m[1], "i") : null; };
const [rOwner, rRepo, rAcct, rCal, rGa4] = ["RxOwner", "RxRepo", "RxAcct", "RxCal", "RxGa4"].map(rxOf);
check("input patterns are defined", [rOwner, rRepo, rAcct, rCal, rGa4].every(Boolean));
if ([rOwner, rRepo, rAcct, rCal, rGa4].every(Boolean)) {
  const link = "https://github.com/ffsfssoftwares-official/Tophcomm-Website.git";
  const id = "0123456789abcdef0123456789abcdef";
  check("a github.com link is not an owner name (it is parsed instead)", !rOwner.test(link));
  check("a repository name is not a Cloudflare Account ID", !rAcct.test("Tophcomm-Website"));
  check("a Cloudflare Account ID is not a Cal.com link", !rCal.test(id) && rAcct.test(id));
  check("a repository name is accepted and a link is not", rRepo.test("Tophcomm-Website") && !rRepo.test(link));
  check("owner names: valid accepted, invalid refused", rOwner.test("ffsfssoftwares-official") && !rOwner.test("-bad") && !rOwner.test("bad-") && !rOwner.test("has space"));
  check("Cal.com and GA4 formats", rCal.test("fritz/discovery-call") && !rCal.test("fritz") && rGa4.test("G-ABC123XYZ9") && !rGa4.test("UA-123"));
}
check("inputs use Ask-Valid, repair shifted saved answers and parse links", /function Ask-Valid/.test(ps) && /function Parse-GitHubRef/.test(ps) && /\$calDef -match \$RxAcct/.test(ps));
check("an existing repository is never overwritten without a backup branch and a yes", /backup-before-go-live/.test(ps) && /--force-with-lease/.test(ps) && /Keep the old content on a backup branch/.test(ps));
check("a private existing repository is only made public after a yes", /Make \$full public now\?/.test(ps) && /--accept-visibility-change-consequences/.test(ps));
check("the Cloudflare token is tidied, length-checked, verified both ways and asked again up to three times", /function Test-CfToken/.test(ps) && /\/user\/tokens\/verify/.test(ps) && /accounts\/\$accountId\/tokens\/verify/.test(ps) && /\$tries -ge 3/.test(ps) && /\$len -lt 30/.test(ps));
check("the token itself is never printed (only its length)", !/Write-(Host|Info|Bad|Ok|Warn2)[^\n]*\$(script:CfToken|tok)\b(?!\.Length)/.test(ps.replace(/\$len/g, "")));
check("the token prompt lists all 11 permissions and opens the token page", ["Zone Settings > Edit","DNSSEC > Edit","Email Routing Rules > Edit","Transform Rules > Edit","Workers KV Storage > Edit","Turnstile > Edit","Access: Apps and Policies > Edit","Email Routing Addresses > Edit"].every((x) => ps.includes(x)) && /Start-Process 'https:\/\/dash\.cloudflare\.com\/profile\/api-tokens'/.test(ps));
check("a missing Cloudflare site is added by hand while the window waits (no stop), and a zone lookup error is shown", /Press Enter once the site is added/.test(ps) && /\$script:ZoneErr = "\$_"; return \$null/.test(ps) && /Add a domain/.test(ps));
check("the token permissions are probed before the bootstrap and missing ones are named (9 probes, advisory when unclear)", /function Test-CfPermissions/.test(ps) && (ps.match(/@\{ n = '(Zone|Account) >/g) || []).length === 9 && /Test-CfPermissions \$zone\.id \$accountId/.test(ps) && /[sS]tate = 'unchecked'/.test(ps));
check("easy token path: a helper token builds the exact working token from Cloudflare's permission list (all zones of this account, 14-day expiry, runs before the zone lookup when the pasted token cannot see zones, fallback to manual)", /function New-CfWorkToken/.test(ps) && /user\/tokens\/permission_groups/.test(ps) && /Cf 'POST' '\/user\/tokens'/.test(ps) && /AddDays\(14\)/.test(ps) && /'com\.cloudflare\.api\.account\.zone\.\*'/.test(ps) && /if \(-not \$zone -and \$script:ZoneErr\)/.test(ps) && (ps.match(/scope = '(zone|account)'/g) || []).length === 11 && /if \(New-CfWorkToken/.test(ps) && /Create Additional Tokens/.test(ps));
check("the new token value is never printed", !/Write-(Host|Info|Bad|Ok|Warn2)[^\n]*\$new\.value/.test(ps));
check("the helper token is deleted only after a yes, and with itself", /Confirm-Step 'Delete the helper token/.test(ps) && /\$script:CfToken = \$helper/.test(ps));
check("secrets are read with a hidden prompt", /Read-Host[^\n]*-AsSecureString/.test(ps));
const writes = ps.split("\n").filter((l) => /(Set-Content|Out-File|Add-Content|>\s*\$|\.WriteAll)/.test(l));
check("only non-secret state, git-ignore, the log, the public next-steps list and GitHub's own (already masked) failing-run text are ever written to disk", writes.every((l) => /StateFile|\$gi\b|\$syncTarget|Set-State|ConvertTo-Json -Depth 6|NEXT-STEPS\.txt|\$ciLog\b/.test(l)), writes.join(" || ").slice(0, 200));
check("Cloudflare token env var is removed after the bootstrap and before wrangler", /Remove-Item Env:CLOUDFLARE_API_TOKEN/.test(ps));
check("the Turnstile and Resend secrets are never echoed", !/Write-(Host|Info|Ok|Warn2|Bad)[^\n]*\$(ts|rk|secrets\[|script:ResendKey|script:CfToken)/.test(ps));
check("git add -A happens only after .gitignore covers logs, state and config", /go-live-logs\//.test(ps) && /\.go-live-state\.json/.test(ps) && /go-live\.config\.json/.test(ps));

// ---- FIX-FORM.bat (the dedicated contact-form fix) and the launcher's argument mapping
const fixBat = readFileSync("FIX-FORM.bat", "latin1");
const fixIdx = fixBat.indexOf(MARK + "\r\n");
check("FIX-FORM.bat is ASCII only, CRLF only, with exactly one marker", !/[^\x00-\x7F]/.test(fixBat) && !/(^|[^\r])\n/.test(fixBat) && fixIdx > 0 && fixBat.indexOf(MARK, fixIdx + 1) === -1);
check("the PowerShell inside FIX-FORM.bat is identical to go-live/go-live.ps1", fixBat.slice(fixIdx + MARK.length + 2).replace(/\r\n/g, "\n") === ps.replace(/\r\n/g, "\n"));
const fixCmd = fixBat.slice(0, fixIdx).split("\r\n").find((l) => l.startsWith("powershell "));
check("FIX-FORM.bat forces -FixForm and stays under cmd's line limit", !!fixCmd && /\$h\['FixForm'\]=\$true;/.test(fixCmd) && fixCmd.length < 4000);
check("both launchers pass -From and -Only <value> through as values (a bare -Only would break the phase list)", [cmdLine, fixCmd].every((l) => l && /\$n -eq 'From' -or \$n -eq 'Only'/.test(l) && /\$h\[\$n\]=\$a\[\$k\]/.test(l)));
check("FIX-FORM.bat exits before the embedded script and never echoes a key", /exit \/b %RC%\r\n(::MJS-BEGIN[\s\S]*::MJS-END\r\n)?$/.test(fixBat.slice(0, fixIdx)) && !/echo[^\r]*re_[A-Za-z0-9]{10}/.test(fixBat.slice(0, fixIdx)));
check("-FixForm runs the key-free Email Routing fix, and -FixFormResend keeps the old Resend flow", /\[switch\]\$FixForm/.test(ps) && /if \(\$FixFormResend\) \{ Invoke-FixForm \} elseif \(\$FixForm\) \{ Invoke-FixFormRouting \} else \{/.test(ps));
check("the form fix requires a Resend key (Enter does not skip; three bad tries stop)", /Ensure-ResendKey -Required/.test(ps) && /\[switch\]\$Required/.test(ps) && /if \(\$Required\) \{ Stop-GoLive 'No valid Resend key/.test(ps));
const fixBody = ps.slice(ps.indexOf("function Invoke-FixForm"), ps.indexOf("# ================================================================== MAIN"));
check("the form fix sets ONLY RESEND_API_KEY on the Worker and does not rotate other secrets", /RESEND_API_KEY = \$script:ResendKey/.test(fixBody) && !/TURNSTILE_SECRET|IP_HASH_SALT|Get-TurnstileSecret/.test(fixBody));
check("the form fix runs the Resend domain and DNS step, deploys, then confirms /health reports mail true", /Phase-Email/.test(fixBody) && /(wrangler','deploy|Invoke-WorkerDeploy)/.test(fixBody) && /\/health/.test(fixBody) && /\.mail -eq \$true/.test(fixBody));
check("the form fix tells the user how to test and to swap in a sending-only key later", /NOW TEST THE WEBSITE/.test(fixBody) && /Sending access/.test(fixBody));
check("Stop-GoLive names the right batch file for each mode", /if \(\$FixForm -or \$FixFormResend\) \{ Write-Host '  Fix that, then run FIX-FORM\.bat again\./.test(ps));
{
  const rt = ps.slice(ps.indexOf("function Update-WorkerMailConfig"), ps.indexOf("function Ensure-AccessValues"));
  const rf = ps.slice(ps.indexOf("function Invoke-FixFormRouting"), ps.indexOf("function Invoke-FixForm {"));
  check("the default form fix needs no Resend key, no Resend call and never asks for a secret", !/Ensure-ResendKey|Phase-Email|Test-MailPath|Test-ResendKeyLive|Ask-Secret|Read-Hidden|RESEND_API_KEY|api\.resend\.com/.test(rf));
  check("the default form fix signs in to Wrangler, deploys the Worker and checks /health reports mail true", /Ensure-WranglerLogin/.test(rf) && /(wrangler','deploy|Invoke-WorkerDeploy)/.test(rf) && /\/health/.test(rf) && /\.mail -eq \$true/.test(rf));
  check("the form fix adds NOTIFY_TO and the send_email MAIL binding to an older wrangler.toml in place", /function Update-WorkerMailConfig/.test(rt) && /NOTIFY_TO/.test(rt) && /\[\[send_email\]\]/.test(rt) && /name = "MAIL"/.test(rt) && /WriteAllText/.test(rt));
  check("the vars section is patched with the Regex instance Replace (the static overload has no count)", /New-Object Text\.RegularExpressions\.Regex/.test(rt) && !/\[regex\]::Replace/.test(rt));
  check("wrangler.toml is written without a byte order mark so the TOML parser accepts it", /UTF8Encoding\(\$false\)/.test(rt));
  check("a reset wrangler.toml is restored from Cloudflare first (the only step that needs a token), before the mail settings are added", /function Restore-WorkerToml/.test(ps) && rf.indexOf("Restore-WorkerToml") > -1 && rf.indexOf("Restore-WorkerToml") < rf.indexOf("Update-WorkerMailConfig"));
  check("the form fix explains each mail failure code and what to do", ["mail_unverified_inbox","mail_sender","mail_not_set_up","spam_check"].every((c) => rf.includes(c)));
  check("the form fix tells the user to deploy the site if the page shows no code", /GO-LIVE\.bat -Only github,deploy/.test(rf));
}
const workerSrc = readFileSync("workers/contact-form/src/index.ts", "utf8");
check("the Worker /health reports only a boolean for mail, never a key or an address", /mail: mailConfigured\(env\)/.test(workerSrc) && !/mail: env\.RESEND_API_KEY/.test(workerSrc) && !/mail: env\.NOTIFY_TO/.test(workerSrc));

// ---- ADD-AI-ANALYTICS.bat (AI employee + analytics provisioning)
{
  const aiBat = readFileSync("ADD-AI-ANALYTICS.bat", "latin1");
  const aiIdx = aiBat.indexOf(MARK);
  check("ADD-AI-ANALYTICS.bat is ASCII only, CRLF only, with exactly one marker", !/[^\x00-\x7F]/.test(aiBat) && !/(^|[^\r])\n/.test(aiBat) && aiIdx > 0 && aiBat.indexOf(MARK, aiIdx + 1) === -1);
  check("the PowerShell inside ADD-AI-ANALYTICS.bat is identical to go-live/go-live.ps1", aiBat.slice(aiIdx + MARK.length + 2).replace(/\r\n/g, "\n") === ps.replace(/\r\n/g, "\n"));
  const aiCmd = aiBat.split("\r\n").find((l) => l.startsWith("powershell"));
  check("ADD-AI-ANALYTICS.bat forces -AddAi and stays under cmd's line limit", !!aiCmd && /\$h\['AddAi'\]=\$true;/.test(aiCmd) && aiCmd.length < 4000);
  const fn = ps.slice(ps.indexOf("function Invoke-AddAi"), ps.indexOf("function Invoke-FixFormRouting"));
  check("AddAi asks for no secret and no token (Wrangler sign-in only)", !/Ask-Secret|Read-Hidden|Ensure-CfToken|Collect-Secrets/.test(fn) && /Ensure-WranglerLogin/.test(fn));
  check("AddAi creates the D1 database only when it does not exist, in Asia Pacific, with prompts answered non-interactively", /Get-AnalyticsDbId \$wdir/.test(fn) && /'d1','create','tophcomm-analytics','--location','apac'\) -StdIn 'n'/.test(fn));
  check("AddAi runs the migration against the remote database from the migration file", /'d1','execute','tophcomm-analytics','--remote','--file=migrations\/0001_init\.sql','--yes'/.test(fn));
  check("AddAi deploys the Worker and then checks /health for analytics and chat", /('wrangler','deploy'|Invoke-WorkerDeploy)/.test(fn) && /\$o\.chat -eq \$true/.test(fn) && /\$o\.analytics -eq \$true/.test(fn));
  check("AddAi restores a reset wrangler.toml and keeps the mail settings before patching", fn.indexOf("Restore-WorkerToml") > 0 && fn.indexOf("Restore-WorkerToml") < fn.indexOf("Update-WorkerInsightsConfig") && /Update-WorkerMailConfig/.test(fn));
  const setupFn = ps.slice(ps.indexOf("function Invoke-SetupAll"), ps.indexOf("# ================================================================== MAIN"));
  const allBat = readFileSync("SETUP-ALL.bat", "latin1");
  const allCmd = allBat.split("\r\n").find((l) => l.startsWith("powershell"));
  check("SETUP-ALL.bat forces -SetupAll, is CRLF and stays under cmd's line limit", !!allCmd && /\$h\['SetupAll'\]=\$true;/.test(allCmd) && allCmd.length < 4000 && allBat.includes("\r\n") && !/[^\x00-\x7F]/.test(allBat));
  check("SetupAll runs the steps in a safe order: tools, Worker and AI, inputs, GitHub, deploy, live checks", ["Phase-Preflight", "Invoke-AddAi -Chain", "Phase-Inputs", "Phase-GitHub", "Phase-Deploy", "Phase-Checks"].every((x, i, arr) => setupFn.indexOf(x) >= 0 && (i === 0 || setupFn.indexOf(x) > setupFn.indexOf(arr[i - 1]))));
  check("SetupAll is wired into the main dispatch and asks for no key or token", /if \(\$SetupAll\) \{ Invoke-SetupAll \}/.test(ps) && !/Ask-Secret|Ensure-CfToken|Ensure-ResendKey/.test(setupFn));
  const live = ps.slice(ps.indexOf("function Test-AiLive"), ps.indexOf("function Invoke-AddAi"));
  check("the live AI test refuses a foreign origin, opens a session and asks one real question", /evil\.example/.test(live) && /api\/chat\/session/.test(live) && /api\/chat"/.test(live) && /-eq 403/.test(live));
  check("the live AI test explains every known failure code", ["ai_unavailable", "ai_not_set_up", "chat_off"].every((c) => live.includes(c)));
  check("the HTTP helper reads the body of 4xx answers (Windows PowerShell 5.1 throws on them)", /ErrorDetails/.test(ps.slice(ps.indexOf("function Invoke-Http"), ps.indexOf("function Test-AiLive"))));
  const bk = ps.slice(ps.indexOf("function Test-BookingLive"), ps.indexOf("function Invoke-AddAi"));
  check("the live booking test reads the slot list, reports free times, and explains off, empty and old-Worker cases", /api\/booking\/slots/.test(bk) && /free times/.test(bk) && /switched off/.test(bk) && /no free times/.test(bk) && /SETUP-ALL\.bat/.test(bk));
  check("live checks probe the guided questions endpoint and the two new legal pages", /api\/chat\/flow/.test(ps) && /\$SiteBase\/refunds/.test(ps) && /\$SiteBase\/accessibility/.test(ps));
  check("AddAi and the live checks both test the booking calendar", /\[void\]\(Test-BookingLive\)/.test(fn) && /Booking calendar answers/.test(ps));
  const mjsSrc = readFileSync("scripts/cloudflare-bootstrap.mjs", "utf8").replace(/\r\n/g, "\n").replace(/\n$/, "");
  const carried = allBat.slice(allBat.indexOf("::MJS-BEGIN") + 11, allBat.indexOf("::MJS-END")).replace(/^\r?\n/, "").replace(/\r\n/g, "\n").replace(/\n$/, "");
  check("every launcher carries the newest Cloudflare setup script, so replacing only the .bat brings its fixes", carried === mjsSrc && allBat.indexOf("::MJS-BEGIN") < allBat.indexOf("::PS-BEGIN") && allBat.indexOf("::MJS-END") < allBat.indexOf("::PS-BEGIN"));
  check("the carried script comes after the batch file's exit, so cmd never runs it", allBat.indexOf("exit /b %RC%") < allBat.indexOf("::MJS-BEGIN"));
  check("the engine syncs the carried setup script at the start of every run", /Sync-SelfScript\r?\n\s+if \(\$FixCi\) \{ Invoke-FixCi \} elseif \(\$Growth\) \{ Invoke-Growth \} elseif \(\$SetupAll\)/.test(ps) && /cloudflare-bootstrap\.mjs/.test(ps.slice(ps.indexOf("function Sync-SelfScript"), ps.indexOf("function Sync-SelfScript") + 2500)));
  {
    const kvfn = ps.slice(ps.indexOf("function Restore-KvViaWrangler"), ps.indexOf("function Restore-WorkerToml"));
    check("both wrangler.toml restores use the restore-only mode (no zone, DNS, email or Turnstile calls)", (ps.match(/'--restore-only','--write-wrangler'/g) || []).length === 2);
    check("a KV id still missing after the token path is read through Wrangler (both restore sites)", (ps.match(/Restore-KvViaWrangler \$toml/g) || []).length === 2);
    check("the Wrangler fallback lists first and creates the namespace only when none exists", /kv','namespace','list'/.test(kvfn) && /\$attempt -eq 1/.test(kvfn) && /kv','namespace','create','FORMS_KV'/.test(kvfn));
    check("the Wrangler fallback reads each namespace as its own block and never needs a token", /\\\{\[\^\{\}\]\*\\\}/.test(kvfn) && !/CfToken|CLOUDFLARE_API_TOKEN/.test(kvfn));
    check("the Wrangler fallback writes the id over the placeholder only", /Replace\('REPLACE_WITH_KV_NAMESPACE_ID', \$kvId\)/.test(kvfn));
    check("the API token is removed from the environment before the Wrangler fallback runs (both sites)", !/Restore-KvViaWrangler[^\n]*\n[^\n]*CLOUDFLARE_API_TOKEN\s*=/.test(ps) && (ps.match(/Remove-Item Env:CLOUDFLARE_API_TOKEN[^\n]*\n\s*if \(\(Get-Content -LiteralPath \$toml -Raw\) -match 'REPLACE_WITH_KV_NAMESPACE_ID'\) \{ \[void\]\(Restore-KvViaWrangler/g) || []).length === 2);
  }
  {
    const dep = ps.slice(ps.indexOf("function Invoke-WorkerDeploy"), ps.indexOf("function Restore-KvViaWrangler"));
    const acc = ps.slice(ps.indexOf("function Ensure-AccessValues"), ps.indexOf("function Invoke-WorkerDeploy"));
    check("every Worker deploy goes through one helper", (ps.match(/Must 'Worker deploy' \(Invoke-WorkerDeploy\)/g) || []).length === 4 && !/Must 'Worker deploy' \(Invoke-Native/.test(ps));
    check("the deploy helper fills the Access values first", /Ensure-AccessValues \$tomlPath/.test(dep) && dep.indexOf("Ensure-AccessValues") < dep.indexOf("wrangler','deploy"));
    check("a missing workers.dev subdomain (10063) opens the Workers page, waits, and retries the deploy once", /10063\|workers\\\.dev subdomain/.test(dep) && /Start-Process \$subUrl/.test(dep) && /Pause-Step/.test(dep) && (dep.match(/wrangler','deploy'/g) || []).length === 2);
    check("the Access step takes the saved values, then asks once, validates the AUD tag and never blocks the deploy", /Get-State 'accessTeamDomain'/.test(acc) && /Get-State 'accessAud'/.test(acc) && /\^\[0-9a-f\]\{64\}\$/.test(acc) && /-Optional/.test(acc) && !/Stop-GoLive/.test(acc));
    check("the Access step writes only the two public values and prints neither a token nor a key", /ACCESS_TEAM_DOMAIN/.test(acc) && /ACCESS_AUD/.test(acc) && !/CfToken|ResendKey|CLOUDFLARE_API_TOKEN/.test(acc));
  }
  {
    const chk = ps.slice(ps.indexOf("function Phase-Checks"), ps.indexOf("function Show-Board"));
    check("the console gate check does not follow redirects and accepts only 302, 401 or 403 (never 200)", /MaximumRedirection 0/.test(chk) && /@\(302,401,403\) -contains \$gcode/.test(chk) && !/@\(401,403,302,200\)/.test(chk));
    check("FIX-CI re-checks a not-refreshed pull request and calls it done when Dependabot closed it meanwhile", /\$hd = Get-PrHead \$full \$num[\s\S]{0,260}-ne 'OPEN'[\s\S]{0,260}Nothing to do/.test(ps));
    {
      const ci = ps.slice(ps.indexOf("function Get-PrChecks"), ps.indexOf("function Invoke-Growth"));
      const wf = (f) => readFileSync(".github/workflows/" + f, "utf8");
      check("FixCi: publishes first, then closes major-version proposals but keeps security fixes", ci.indexOf("Phase-GitHub") > 0 && ci.indexOf("Phase-GitHub") < ci.indexOf("'pr','close'") && /\$isMajor = Test-MajorBump \$title/.test(ci) && /\$isMajor -and -not \$isSecurity/.test(ci) && /\[string\]\$lb\.name -eq 'security'/.test(ci) && /number,title,headRefName,labels/.test(ci));
      check("Test-MajorBump reads 'from X to Y' and only a rising first number counts", /from v\?\(\\d\+\)\\S\* to v\?\(\\d\+\)/.test(ps) && /\[int64\]\$m\.Groups\[2\]\.Value -gt \[int64\]\$m\.Groups\[1\]\.Value/.test(ps));
      check("GitHub Actions major bumps are recognised from the branch and our pinned version, not from hash-only titles", /dependabot\/github_actions\/\(\.\+\)-\(\\d\+\)/.test(ci) && /function Get-PinnedActionMajor/.test(ps) && /uses:\\s\*/.test(ps));
      check("FixCi judges a pull request only after Dependabot pushed a NEW commit, and says so when it did not", /before\[\$num\]/.test(ci) && /\$hd\.Sha -ne \$before\[\$num\]/.test(ci) && /OLD commit/.test(ci) && /\$ck\.Total -eq 0/.test(ci));
      check("the CodeQL actions are grouped so init and analyze always move together", /codeql:\s*\n\s*patterns: \["github\/codeql-action\/\*"\]/.test(readFileSync(".github/dependabot.yml", "utf8")));
      check("the failing-run explanation reads the PR's current commit and prints the failing step and first error lines", /--commit/.test(ci) && /headRefOid/.test(ci) && /failing step:/.test(ci) && /Select-Object -First 12/.test(ci));
      check("dependabot.yml proposes only grouped minor and patch updates in every folder", (() => { const y = readFileSync(".github/dependabot.yml", "utf8"); return (y.match(/package-ecosystem:/g) || []).length === 5 && (y.match(/version-update:semver-major/g) || []).length === 5 && (y.match(/minor-and-patch:/g) || []).length === 5; })());
      check("FixCi: asks Dependabot to recreate, waits at most 15 minutes, and saves the failing logs", /@dependabot recreate/.test(ci) && /AddMinutes\(15\)/.test(ci) && /--log-failed/.test(ci) && /ci-pr/.test(ci));
      check("FixCi: never prints or stores a secret, and ConvertFrom-Json results are enumerated with foreach", !/Read-Host|SecureString|\$script:CfToken|RESEND/.test(ci) && /foreach \(\$x in \$obj\)/.test(ci));
      check("FIX-CI.bat is generated and carries the engine and the FixCi switch", readFileSync("FIX-CI.bat", "latin1").includes("function Invoke-FixCi") && /\$h\['FixCi'\]=\$true/.test(readFileSync("FIX-CI.bat", "latin1")));
      check("Lighthouse tests the home route of a live-mode build (not /index.html, which the app treats as a missing page)", /"http:\/\/localhost\/"/.test(readFileSync("lighthouserc.json", "utf8")) && /VITE_SITE_LIVE: "true"/.test(wf("lighthouse.yml")));
      check("CodeQL is skipped only for Dependabot-triggered runs", /if: github\.actor != 'dependabot\[bot\]'/.test(wf("codeql.yml")));
    }
    check("console gate reads the real status with curl.exe first, then falls back to Invoke-WebRequest", /Have 'curl\.exe'/.test(chk) && /'--max-redirs','0'/.test(chk) && /if \(\$gcode -le 0\)\s*\{\s*try \{ \$gr = Invoke-WebRequest/.test(chk));
    check("an unreadable console answer is described as not a failure", /NOT a failure/.test(chk));
    check("the stray .github/workers check only warns, and the gate removes its own temp file", /contents\/\.github\/workers/.test(chk) && /Remove-Item -LiteralPath \$gtmp/.test(chk));
    check("the closing list reads form mail from /health and no longer asks for a Resend key", /\$hm\.Json\.mail -eq \$true/.test(chk) && !/Resend key not set/.test(chk) && /FIX-FORM\.bat \(it needs no key\)/.test(chk));
  }
  {
  const gr = ps.slice(ps.indexOf("function Invoke-Growth"), ps.indexOf("function Invoke-SetupAll"));
  const gv = ps.slice(ps.indexOf("function Add-GoogleVerification"), ps.indexOf("function Test-GrowthLive"));
  const gl = ps.slice(ps.indexOf("function Test-GrowthLive"), ps.indexOf("function Invoke-Growth"));
  check("Growth: -Growth switch exists and dispatches to Invoke-Growth", /\[switch\]\$Growth/.test(ps) && /if \(\$Growth\) \{ Invoke-Growth \}/.test(ps));
  check("Growth: the Worker is deployed (AddAi chain) before the site is published", gr.indexOf("Invoke-AddAi -Chain") > -1 && gr.indexOf("Invoke-AddAi -Chain") < gr.indexOf("Phase-Deploy"));
  check("Growth: the Resend key is optional (Enter skips) and is set as a Worker secret, never printed", /Ensure-ResendKey\r?\n/.test(gr) && !/Ensure-ResendKey -Required/.test(gr) && /RESEND_API_KEY/.test(gr) && !/Write-(Host|Info|Ok|Bad|Warn2)[^\n]*ResendKey/.test(gr));
  check("Growth: the domain is added to Resend before the secret is set", gr.indexOf("Phase-Email") > -1 && gr.indexOf("Phase-Email") < gr.indexOf("wrangler','secret','bulk'"));
  check("Growth: Google TXT is optional, public, validated and idempotent", /\$RxGoogle/.test(ps) && /-Optional/.test(gv) && /already in DNS/.test(gv) && /type = 'TXT'/.test(gv) && /google-site-verification=/.test(gv));
  check("Growth: the live check covers follow-ups, the unsubscribe route, the IndexNow key file and llms.txt", /followups -eq \$true/.test(gl) && /api\/unsub/.test(gl) && /26568ed0e6d41e9e6b6b30d5edc7f38c/.test(gl) && /llms\.txt/.test(gl));
  check("Growth: tells the owner nothing is emailed until Follow-ups is switched on", /Nothing is emailed to visitors until YOU switch Follow-ups on/.test(gr));
  check("Growth: ends with the numbered next steps and runs the standard live checks", /Phase-Checks/.test(gr) && /docs\/SEO-PLAYBOOK\.md/.test(gr) && /docs\/SOCIAL-REPLIES\.md/.test(gr));
  check("Growth: GROWTH-SETUP.bat is generated and carries the engine", readFileSync("GROWTH-SETUP.bat", "latin1").includes("function Invoke-Growth"));
}
check("AddAi keeps a safety copy of wrangler.toml before patching it, and git ignores it", fn.indexOf("wrangler.toml") > 0 && /toml \+ '\.bak'/.test(fn) && /'wrangler\.toml\.bak'/.test(ps));
  check("AddAi tells the owner the next step (GO-LIVE.bat -Only github,deploy)", /GO-LIVE\.bat -Only github,deploy/.test(fn));
  const cfg = ps.slice(ps.indexOf("function Update-WorkerInsightsConfig"), ps.indexOf("function Apply-InsightsBindings"));
  check("the toml patch is idempotent: each block is added only when missing, and the database id is corrected in place", /-notmatch '\(\?m\)\^\\\[ai\\\]'/.test(cfg) && /-notmatch '\(\?m\)\^\\\[\\\[d1_databases\\\]\\\]'/.test(cfg) && /-notmatch '\(\?m\)\^\\\[triggers\\\]'/.test(cfg) && /\.Replace\(\$t, \(/.test(cfg) && !/\[regex\]::Replace/.test(cfg));
  check("the toml patch writes UTF-8 without a BOM", /UTF8Encoding\(\$false\)/.test(cfg));
  const deploys = [...ps.matchAll(/Apply-InsightsBindings \$toml/g)].length;
  check("every other Worker deploy keeps the AI and analytics bindings (Worker phase, FIX-FORM, FIX-FORM resend)", deploys === 3, "calls=" + deploys);
  const ap = ps.slice(ps.indexOf("function Apply-InsightsBindings"), ps.indexOf("function Invoke-AddAi"));
  check("keeping the bindings never creates anything and never stops the run", !/d1','create'/.test(ap) && !/Stop-GoLive/.test(ap) && /catch/.test(ap));
  check("the repository wrangler.toml ships without a D1 placeholder (it would break other deploys)", !/d1_databases/.test(readFileSync("workers/contact-form/wrangler.toml", "utf8").replace(/^#.*$/gm, "")));
  check("the analytics migration is idempotent", !/DROP TABLE/i.test(readFileSync("workers/contact-form/migrations/0001_init.sql", "utf8")) && /CREATE TABLE IF NOT EXISTS events/.test(readFileSync("workers/contact-form/migrations/0001_init.sql", "utf8")));
  const w = readFileSync("workers/contact-form/src/index.ts", "utf8");
  check("the Worker /health adds only booleans for analytics and chat", /analytics: Boolean\(env\.DB\), chat: chatReady\(env\)/.test(w));
}

console.log(fails ? `\n${fails} go-live check(s) FAILED` : "\nGo-live static checks passed");
process.exit(fails ? 1 : 0);
