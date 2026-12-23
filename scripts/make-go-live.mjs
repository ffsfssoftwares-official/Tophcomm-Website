#!/usr/bin/env node
// Builds GO-LIVE.bat and FIX-FORM.bat (project root) from go-live/go-live.ps1. Each .bat carries the PowerShell program
// inside itself, so ONE file is all you need to double-click. Run `node scripts/make-go-live.mjs` after editing go-live/go-live.ps1.
import { readFileSync, writeFileSync } from "node:fs";

export const MARKER = "::PS-BEGIN";
const ps = readFileSync("go-live/go-live.ps1", "utf8").replace(/\r\n/g, "\n");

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
  banner: ["Tophcomm Systems ^| FS Softwares  -  fix the website contact form", "Changes only the email sending: Resend domain, its DNS records, and the mail key on the Worker."],
  needs: ["Have ready: a Resend API key (resend.com ^> API Keys ^> Create API Key ^> Full access) and your Cloudflare API token.", "Takes about 10 minutes. Nothing you type is shown or saved."],
  preset: "$h['FixForm']=$true; ",
  okLines: ["Finished. Send a test message from the Contact page. The log is in the go-live-logs folder."],
  failLines: ["Stopped. Read the message above, fix it, then double-click FIX-FORM.bat again."],
});
