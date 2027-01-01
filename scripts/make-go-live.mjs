#!/usr/bin/env node
// Builds GO-LIVE.bat and FIX-FORM.bat (project root) from go-live/go-live.ps1. Each .bat carries the PowerShell program
// inside itself, so ONE file is all you need to double-click. Run `node scripts/make-go-live.mjs` after editing go-live/go-live.ps1.
import { readFileSync, writeFileSync } from "node:fs";

export const MARKER = "::PS-BEGIN";
const ps = readFileSync("go-live/go-live.ps1", "utf8").replace(/\r\n/g, "\n");
const mjs = readFileSync("scripts/cloudflare-bootstrap.mjs", "utf8").replace(/\r\n/g, "\n").replace(/\n$/, "");

// Reads this very file, cuts everything after the marker line, runs it as a script block. Arguments: -Flag switches, and
// -From <phase> / -Only <phase,phase> take a value. `preset` forces extra switches (used by FIX-FORM.bat).
const psCommand = (preset) =>
  `powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:GOLIVE_SELF); $i=$t.IndexOf('::PS'+'-BEGIN'); $sb=[ScriptBlock]::Create($t.Substring($i+10)); $h=@{}; $a=@($env:GOLIVE_ARGS -split '\\s+' | Where-Object { $_ }); for($k=0;$k -lt $a.Count;$k++){ $n=$a[$k].TrimStart('-'); if(($n -eq 'From' -or $n -eq 'Only') -and ($k+1) -lt $a.Count){ $k++; $h[$n]=$a[$k] } else { $h[$n]=$true } }; ${preset}& $sb @h"`;

function build({ file, title, banner, needs, preset, okLines, failLines }) {
  const launcher = [
    "@echo off",
    "setlocal EnableExtensions",
    `title ${title}`,
    'cd /d "%~dp0"',
    'set "GOLIVE_ROOT=%~dp0"',
    'set "GOLIVE_SELF=%~f0"',
    'set "GOLIVE_ARGS=%*"',
    "echo.",
    ...banner.map((l) => `echo   ${l}`),
    "echo   Folder: %~dp0",
    "echo.",
    'if not exist "%~dp0package.json" (',
    "  echo   package.json was not found next to this file.",
    `  echo   Unzip the whole project first, then double-click ${file} inside the project folder.`,
    "  pause",
    "  exit /b 2",
    ")",
    "where powershell >nul 2>nul",
    "if errorlevel 1 (",
    "  echo   Windows PowerShell was not found on this computer.",
    "  pause",
    "  exit /b 3",
    ")",
    ...needs.map((l) => `echo   ${l}`),
    psCommand(preset),
    'set "RC=%ERRORLEVEL%"',
    "echo.",
    'if "%RC%"=="0" (',
    ...okLines.map((l) => `  echo   ${l}`),
    ") else (",
    ...failLines.map((l) => `  echo   ${l}`),
    ")",
    "pause",
    "exit /b %RC%",
    // Never read by cmd (it exits above). Carried so replacing only this file also brings the newest Cloudflare setup script.
    "::MJS-BEGIN",
    ...mjs.split("\n"),
    "::MJS-END",
    MARKER,
  ];
  const out = launcher.join("\r\n") + "\r\n" + ps.split("\n").join("\r\n");
  if (/[^\x00-\x7F]/.test(out)) throw new Error(`${file} must be ASCII only`);
  writeFileSync(file, out);
  console.log(`${file} written (${out.length} bytes, ${out.split("\r\n").length} lines)`);
}

build({
  file: "GO-LIVE.bat",
  title: "Tophcomm Systems - Go Live",
  banner: ["Tophcomm Systems ^| FS Softwares  -  one-click go-live"],
  needs: [],
  preset: "",
  okLines: ["Finished. The log is in the go-live-logs folder."],
  failLines: ["Stopped. Read the message above, fix it, then double-click GO-LIVE.bat again: it resumes where it stopped."],
});

build({
  file: "FIX-FORM.bat",
  title: "Tophcomm Systems - Fix the contact form",
  banner: ["Tophcomm Systems ^| FS Softwares  -  fix the website contact form", "Sends the form mail through Cloudflare Email Routing. No key, no Resend account, nothing to paste."],
  needs: ["Have ready: nothing. You only click Allow in the browser tab that Wrangler opens (within two minutes).", "Takes about 3 minutes."],
  preset: "$h['FixForm']=$true; ",
  okLines: ["Finished. Send a test message from the Contact page. The log is in the go-live-logs folder."],
  failLines: ["Stopped. Read the message above, fix it, then double-click FIX-FORM.bat again."],
});

build({
  file: "ADD-AI-ANALYTICS.bat",
  title: "Tophcomm Systems - Add the AI employee and analytics",
  banner: ["Tophcomm Systems ^| FS Softwares  -  add the AI employee (Toph) and the analytics", "Free tier. No key to paste. First-party analytics: no cookies, no raw IP addresses."],
  needs: ["Have ready: nothing. You only click Allow in the browser tab that Wrangler opens (within two minutes).", "Takes about 4 minutes."],
  preset: "$h['AddAi']=$true; ",
  okLines: ["Finished. Now run GO-LIVE.bat -Only github,deploy so the website gets the chat window. The log is in the go-live-logs folder."],
  failLines: ["Stopped. Read the message above, fix it, then double-click ADD-AI-ANALYTICS.bat again: it is safe to run more than once."],
});

build({
  file: "SETUP-ALL.bat",
  title: "Tophcomm Systems - One-click setup",
  banner: ["Tophcomm Systems ^| FS Softwares  -  one-click setup of everything", "AI employee (Toph) + analytics + booking calendar + website deploy + live checks, in one run. No key to paste."],
  needs: ["Have ready: nothing. Click Allow in the browser tab Wrangler opens (within two minutes). GitHub may ask you to sign in once.", "Takes about 10 minutes."],
  preset: "$h['SetupAll']=$true; ",
  okLines: ["Finished. Open the website and the console, then read the short list that ends the run. The log is in the go-live-logs folder."],
  failLines: ["Stopped. Read the message above, fix it, then double-click SETUP-ALL.bat again: every step is safe to repeat."],
});

build({
  file: "FIX-CI.bat",
  title: "Tophcomm Systems - Fix the red GitHub checks",
  banner: ["Tophcomm Systems ^| FS Softwares  -  fix the red checks on the Dependabot pull requests", "Publishes the corrected check settings, tidies the proposals, waits for the checks and saves any failing lines."],
  needs: ["Have ready: nothing. GitHub may ask you to sign in once. Answer y if it asks to keep the old content on a backup branch.", "Takes about 15 minutes. The live website does not change."],
  preset: "$h['FixCi']=$true; ",
  okLines: ["Finished. Read the CI FIX line above. If any pull request is still red, send me the lines printed under it. The log is in the go-live-logs folder."],
  failLines: ["Stopped. Read the message above, fix it, then double-click FIX-CI.bat again: every step is safe to repeat."],
});

build({
  file: "GROWTH-SETUP.bat",
  title: "Tophcomm Systems - Auto-replies, follow-ups and search visibility",
  banner: ["Tophcomm Systems ^| FS Softwares  -  auto-replies, follow-up emails, social links and search visibility", "Worker + Resend + optional Google Search Console + site deploy + live checks, in one run."],
  needs: ["Have ready: a Resend key (resend.com > API Keys > Create API Key > Full access), pasted once at a hidden prompt. Enter skips it.", "Also ready: your Cloudflare API token, and (optional) the Google Search Console verification line. Click Allow in the Wrangler tab within two minutes.", "Takes about 12 minutes. Nothing is emailed to visitors until you switch Follow-ups on in the console."],
  preset: "$h['Growth']=$true; ",
  okLines: ["Finished. Read the numbered list at the end, then open the console: Follow-ups and Growth tabs. The log is in the go-live-logs folder."],
  failLines: ["Stopped. Read the message above, fix it, then double-click GROWTH-SETUP.bat again: every step is safe to repeat."],
});
