// Connector hub page (docs/handoff/Tophcomm-Connector-Hub.html): renders, personalises commands, refuses secrets, keeps state, builds the report, accessible.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const FILE = "file://" + path.resolve("docs/handoff/Tophcomm-Connector-Hub.html");
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log((ok ? "PASS  " : "FAIL  ") + n + (d ? "  | " + d : "")); ok ? pass++ : fail++; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith("file:") || u.startsWith("data:") || u.startsWith("blob:") ? r.continue() : (check("page makes no network request", false, u), r.abort()); });
  const p = await ctx.newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  await p.goto(FILE); await p.waitForSelector("#sections .card");
  check("renders 7 sections and 12 connectors", (await p.locator("#sections section.card").count()) === 7 && (await p.locator("details.conn").count()) === 12);
  check("diagram has 13 clickable nodes", (await p.locator("#diagram a.node").count()) === 13);
  check("every diagram node links to an existing connector", await p.evaluate(() => [...document.querySelectorAll("#diagram a.node")].every((a) => document.getElementById(a.getAttribute("href").slice(1)))));
  check("no script errors", errs.length === 0, errs.join(" | "));
  check("no unfilled template tokens", !/\{\{[A-Z]+\}\}/.test(await p.locator("body").innerText()));
  check("connection order has 10 steps", (await p.locator("ol.order li").count()) === 10);

  // personalisation
  await p.fill("#f-owner", "acme-co"); await p.fill("#f-repo", "site-repo"); await p.fill("#f-team", "acmeteam");
  const gh = await p.locator("#c-github").textContent();
  check("commands pick up owner and repo", /gh repo view acme-co\/site-repo/.test(gh) && /gh repo create acme-co\/site-repo --public/.test(gh));
  check("team domain appears in the Access guide", /acmeteam\.cloudflareaccess\.com/.test(await p.locator("#c-access").textContent()));
  check("copy-all block uses the new names", /acme-co\/site-repo/.test(await p.locator("#allChecks").textContent()));
  // validation and secrets
  await p.fill("#f-owner", "bad owner!");
  check("invalid owner is flagged", (await p.locator("#e-owner").textContent()).length > 0);
  for (const [f, v, n] of [["#f-owner", "ghp_" + "b".repeat(30), "GitHub token"], ["#f-repo", "re_" + "A".repeat(30), "Resend key"], ["#f-team", "A".repeat(40), "40-character token"]]) {
    const old = await p.inputValue(f); await p.fill(f, v);
    const msg = await p.locator("#e-" + f.slice(3)).textContent();
    check(`${n} is refused`, /secret/i.test(msg));
    const shown = await p.locator("#c-github").textContent();
    check(`${n} never reaches the commands`, !shown.includes(v));
    await p.fill(f, old);
  }
  await p.fill("#f-owner", "acme-co");

  // statuses, ticks, progress, persistence
  await p.evaluate(() => ["namecheap", "cloudflare"].forEach((id) => (document.getElementById("c-" + id).open = true)));
  const first = p.locator('#c-namecheap input[type="checkbox"]').first(); await first.check();
  await p.selectOption("#st-namecheap", "connected"); await p.selectOption("#st-cloudflare", "working");
  check("progress counts connected services", /^1 of 12 connected$/.test(await p.locator("#progText").textContent()));
  check("diagram dot turns green for a connected service", await p.evaluate(() => document.querySelector('[data-dot="namecheap"]').getAttribute("fill") === "var(--ok)"));
  // Persistence is tested in two halves so a browser's localStorage flush timing cannot make it flaky:
  // (1) what the page wrote, (2) that a fresh page seeded with exactly that restores it.
  const stored = await p.evaluate(() => localStorage.getItem("tc-hub-v1"));
  const sj = JSON.parse(stored || "{}");
  check("page writes status, tick and names to storage", sj["st:namecheap"] === "connected" && sj["st:cloudflare"] === "working" && Object.keys(sj).some((k) => k.startsWith("t:namecheap:") && sj[k] === true) && sj.owner === "acme-co" && sj.repo === "site-repo" && sj.team === "acmeteam", stored);
  check("stored state holds no secret-shaped text", !/re_[A-Za-z0-9]{16}|ghp_|github_pat_|-----BEGIN/.test(stored));
  const q = await ctx.newPage();
  await q.addInitScript((v) => { try { if (!localStorage.getItem("tc-hub-v1")) localStorage.setItem("tc-hub-v1", v); } catch (e) {} }, stored);
  await q.goto(FILE); await q.waitForSelector("#sections .card");
  check("a fresh page restores status, ticks and names", (await q.inputValue("#st-namecheap")) === "connected" && (await q.inputValue("#st-cloudflare")) === "working" && (await q.locator('#c-namecheap input[type="checkbox"]').first().isChecked()) && (await q.inputValue("#f-repo")) === "site-repo" && (await q.inputValue("#f-team")) === "acmeteam");
  check("restored commands use the saved names", /gh repo view acme-co\/site-repo/.test(await q.locator("#c-github").textContent()));
  await q.close();

  // clicking a node opens its guide
  await p.evaluate(() => document.querySelectorAll("details.conn").forEach((d) => (d.open = false)));
  await p.locator('#diagram a.node[href="#c-resend"]').click();
  check("clicking a diagram node opens that connector", await p.evaluate(() => document.getElementById("c-resend").open));
  await p.click("#openAll");
  check("Expand all opens every connector", (await p.locator("details.conn[open]").count()) === 12);
  await p.click("#closeAll");
  check("Collapse all closes every connector", (await p.locator("details.conn[open]").count()) === 0);

  // report
  await p.fill("#r-log", "error\nre_" + "Z".repeat(28)); await p.click("#repBuild");
  check("report refuses a pasted key", /looks like a key/.test(await p.locator("#e-log").textContent()) && (await p.locator("#repOut").isHidden()));
  await p.fill("#r-log", "[FAIL] deploy failed\ncommit 0123456789abcdef0123456789abcdef01234567"); await p.fill("#r-notes", "hub note"); await p.click("#repBuild");
  const rep = await p.inputValue("#repOut");
  check("report lists statuses, notes and log", /Namecheap: Connected/.test(rep) && /Cloudflare[^\n]*: In progress/.test(rep) && /hub note/.test(rep) && /deploy failed/.test(rep) && /acme-co\/site-repo/.test(rep));
  check("a commit hash is not mistaken for a secret", /0123456789abcdef0123456789abcdef01234567/.test(rep));
  check("report contains no secret-shaped text", !/re_[A-Za-z0-9]{16}|ghp_|-----BEGIN/.test(rep));

  // theme and a11y
  await p.click("#openAll");
  for (const theme of ["dark", "light"]) {
    await p.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
    await p.waitForTimeout(600);
    await p.evaluate(AXE);
    const v = await p.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.filter((x) => ["moderate", "serious", "critical"].includes(x.impact)).map((x) => `${x.id}: ${x.nodes.length}`));
    check(`axe: no violations (${theme})`, v.length === 0, v.join("; "));
  }
  await p.click("#themeBtn"); const t1 = await p.getAttribute("html", "data-theme");
  check("theme choice is written to storage", (await p.evaluate(() => localStorage.getItem("tc-hub-theme"))) === t1);
  const q2 = await ctx.newPage();
  await q2.addInitScript((v) => { try { localStorage.setItem("tc-hub-theme", v); } catch (e) {} }, t1);
  await q2.goto(FILE); await q2.waitForSelector("#sections .card");
  check("a fresh page opens in the saved theme", (await q2.getAttribute("html", "data-theme")) === t1);
  await q2.close();

  // phone
  const ph = await ctx.newPage(); await ph.setViewportSize({ width: 360, height: 760 }); await ph.goto(FILE); await ph.waitForSelector("#sections .card");
  await ph.click("#openAll");
  const over = await ph.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check("no sideways scrolling at 360 px with everything open", over <= 1, `${over}px`);
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
