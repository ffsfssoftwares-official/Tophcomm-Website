#!/usr/bin/env node
// Builds GO-LIVE.bat (project root) from go-live/go-live.ps1. The .bat carries the PowerShell program inside itself,
// so ONE file is all you need to double-click. Run `node scripts/make-go-live.mjs` after editing go-live/go-live.ps1.
import { readFileSync, writeFileSync } from "node:fs";

export const MARKER = "::PS-BEGIN";
const ps = readFileSync("go-live/go-live.ps1", "utf8").replace(/\r\n/g, "\n");

const launcher = [
  "@echo off",
  "setlocal EnableExtensions",
  "title Tophcomm Systems - Go Live",
  'cd /d "%~dp0"',
  'set "GOLIVE_ROOT=%~dp0"',
  'set "GOLIVE_SELF=%~f0"',
  'set "GOLIVE_ARGS=%*"',
  "echo.",
  "echo   Tophcomm Systems ^| FS Softwares  -  one-click go-live",
  "echo   Folder: %~dp0",
  "echo.",
  'if not exist "%~dp0package.json" (',
  "  echo   package.json was not found next to this file.",
  "  echo   Unzip the whole project first, then double-click GO-LIVE.bat inside the project folder.",
  "  pause",
  "  exit /b 2",
  ")",
  "where powershell >nul 2>nul",
  "if errorlevel 1 (",
  "  echo   Windows PowerShell was not found on this computer.",
  "  pause",
  "  exit /b 3",
  ")",
  // reads this very file, cuts everything after the marker line, runs it as a script block, maps -Flag / -From name to parameters
  `powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:GOLIVE_SELF); $i=$t.IndexOf('::PS'+'-BEGIN'); $sb=[ScriptBlock]::Create($t.Substring($i+10)); $h=@{}; $a=@($env:GOLIVE_ARGS -split '\\s+' | Where-Object { $_ }); for($k=0;$k -lt $a.Count;$k++){ $n=$a[$k].TrimStart('-'); if($n -eq 'From' -and ($k+1) -lt $a.Count){ $k++; $h['From']=$a[$k] } else { $h[$n]=$true } }; & $sb @h"`,
  'set "RC=%ERRORLEVEL%"',
  "echo.",
  'if "%RC%"=="0" (',
  "  echo   Finished. The log is in the go-live-logs folder.",
  ") else (",
  "  echo   Stopped. Read the message above, fix it, then double-click GO-LIVE.bat again: it resumes where it stopped.",
  ")",
  "pause",
  "exit /b %RC%",
  MARKER,
];
const out = launcher.join("\r\n") + "\r\n" + ps.split("\n").join("\r\n");
if (/[^\x00-\x7F]/.test(out)) throw new Error("GO-LIVE.bat must be ASCII only");
writeFileSync("GO-LIVE.bat", out);
console.log(`GO-LIVE.bat written (${out.length} bytes, ${out.split("\r\n").length} lines)`);
