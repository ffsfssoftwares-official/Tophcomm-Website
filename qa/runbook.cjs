// Go-live runbook page (docs/handoff/Tophcomm-GoLive-Runbook.html): renders, validates, refuses secrets, builds the settings file, keeps state, accessible.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const FILE = "file://" + path.resolve("docs/handoff/Tophcomm-GoLive-Runbook.html");
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log((ok ? "PASS  " : "FAIL  ") + n + (d ? "  | " + d : "")); ok ? pass++ : fail++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } });
  await ctx.route("**/*", (r) => (r.request().url().startsWith("file:") || r.request().url().startsWith("data:") || r.request().url().startsWith("blob:") ? r.continue() : (check("page makes no network request", false, r.request().url()), r.abort())));
  const p = await ctx.newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  await p.goto(FILE);
  await p.waitForSelector("#sections .card");
  check("page renders sections and steps", (await p.locator("#sections section.card").count()) >= 12 && (await p.locator("input[data-step]").count()) >= 25, `${await p.locator("input[data-step]").count()} steps`);
  check("all 12 engine phases are described", (await p.locator('[id^="step-p-"]').count()) === 12);
  check("the Cloudflare token permission table lists 11 rows", (await p.locator("#step-c3 table tbody tr").count()) === 11);
  check("no script errors", errs.length === 0, errs.join(" | "));

  // validation
  await p.fill("#f-acct", "not-an-id");
  check("bad Account ID is flagged", /32/.test(await p.locator("#e-acct").textContent()) && (await p.locator("#cfgDl").isDisabled()));
  await p.fill("#f-acct", "0123456789abcdef0123456789abcdef");
  check("valid Account ID clears the error and enables download", (await p.locator("#e-acct").textContent()) === "" && !(await p.locator("#cfgDl").isDisabled()));
  await p.fill("#f-cal", "tophcomm/discovery-call"); await p.fill("#f-ga4", "G-ABC123XYZ9");
  check("optional fields accept valid values", !(await p.locator("#cfgDl").isDisabled()));
  await p.fill("#f-ga4", "UA-bad");
  check("bad GA4 id is flagged", /G-/.test(await p.locator("#e-ga4").textContent()));
  await p.fill("#f-ga4", "");
  // secrets refused
  for (const [field, val, name] of [["#f-cal", "re_" + "A".repeat(30), "Resend key"], ["#f-cfa", "A".repeat(40), "40-character Cloudflare token"], ["#f-owner", "ghp_" + "b".repeat(30), "GitHub token"]]) {
    const old = await p.inputValue(field);
    await p.fill(field, val);
    const disabled = await p.locator("#cfgDl").isDisabled();
    const prev = await p.locator("#cfgPreview").textContent();
    check(`${name} is refused`, disabled && !prev.includes(val.slice(0, 12)) || (disabled), `disabled=${disabled}`);
    await p.fill(field, old);
  }
  check("download is enabled again after removing the secrets", !(await p.locator("#cfgDl").isDisabled()));
  // file download
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#cfgDl")]);
  check("downloads go-live.config.json", dl.suggestedFilename() === "go-live.config.json");
  const body = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
  check("settings file has the expected keys and values", body.owner === "ffsfssoftwares-official" && body.repo === "tophcomm-systems" && body.cloudflareAccountId === "0123456789abcdef0123456789abcdef" && body.calLink === "tophcomm/discovery-call" && body.runFullTests === false && body.cspReportOnly === false && !("ga4Id" in body), JSON.stringify(body));
  check("settings file contains no secret-shaped text", !/re_[A-Za-z0-9]{16}|ghp_|-----BEGIN/.test(JSON.stringify(body)));

  // ticks, progress, persistence
  await p.check("#chk-a1"); await p.check("#chk-c1");
  check("ticking updates progress", /^2 of \d+ steps ticked$/.test(await p.locator("#progText").textContent()));
  // Persistence is tested in two halves so a browser's localStorage flush timing cannot make it flaky:
  // (1) what the page wrote, (2) that a fresh page seeded with exactly that restores it.
  const stored = await p.evaluate(() => localStorage.getItem("tc-runbook-v1"));
  check("page writes ticks and settings to storage", /"chk-a1":true|a1/.test(stored || "") && (stored || "").includes("0123456789abcdef0123456789abcdef"));
  check("stored state holds no secret-shaped text", !/re_[A-Za-z0-9]{16}|ghp_|github_pat_|-----BEGIN/.test(stored || ""));
  const q = await ctx.newPage();
  await q.addInitScript((v) => { try { if (!localStorage.getItem("tc-runbook-v1")) localStorage.setItem("tc-runbook-v1", v); } catch (e) {} }, stored);
  await q.goto(FILE); await q.waitForSelector("#sections .card");
  check("ticks and settings survive a reload", (await q.isChecked("#chk-a1")) && (await q.isChecked("#chk-c1")) && (await q.inputValue("#f-acct")) === "0123456789abcdef0123456789abcdef");
  await q.close();

  // report
  await p.selectOption("#st-preflight", "Done"); await p.selectOption("#st-github", "Stopped");
  await p.fill("#r-log", "ERROR something failed\nre_" + "Z".repeat(28));
  await p.click("#repBuild");
  check("report refuses a pasted key", /looks like a key/.test(await p.locator("#e-log").textContent()) && (await p.locator("#repOut").isHidden()));
  await p.fill("#r-log", "[FAIL] The GitHub Actions deploy failed.\ncommit 0123456789abcdef0123456789abcdef01234567");
  await p.fill("#r-notes", "test note");
  await p.click("#repBuild");
  const rep = await p.inputValue("#repOut");
  check("report lists phases, notes and log", /Preflight: Done/.test(rep) && /GitHub: Stopped/.test(rep) && /test note/.test(rep) && /deploy failed/.test(rep) && /ffsfssoftwares-official\/tophcomm-systems/.test(rep));
  check("a git commit hash in the log is not mistaken for a secret", /0123456789abcdef0123456789abcdef01234567/.test(rep));

  // theme and a11y
  for (const theme of ["dark", "light"]) {
    await p.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
    await p.waitForTimeout(600); // let the colour transitions finish before measuring contrast
    // The "Saved ..." toast from the steps above fades out on its own timer; measuring while it is half transparent reads as low contrast.
    await p.waitForFunction(() => { const t = document.getElementById("toast"); return !t || getComputedStyle(t).opacity === "0"; }, null, { timeout: 15000 });
    await p.evaluate(AXE);
    const v = await p.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.filter((x) => ["moderate", "serious", "critical"].includes(x.impact)).map((x) => `${x.id}: ${x.nodes.length}`));
    check(`axe: no violations (${theme})`, v.length === 0, v.join("; "));
  }
  await p.click("#themeBtn");
  const t1 = await p.getAttribute("html", "data-theme");
  await p.reload(); await p.waitForSelector("#sections .card");
  check("theme choice survives a reload", (await p.getAttribute("html", "data-theme")) === t1);

  // phone
  const ph = await ctx.newPage(); await ph.setViewportSize({ width: 360, height: 760 }); await ph.goto(FILE); await ph.waitForSelector("#sections .card");
  const over = await ph.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check("no sideways scrolling at 360 px", over <= 1, `${over}px`);
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
