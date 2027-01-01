// Sweeps every design concept x theme across representative routes: accessibility (axe), horizontal overflow, console errors.
// Set QA_SHOTS=<dir> to also save full-page screenshots.
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const BASE = process.env.QA_BASE || "http://localhost:4173";
const SHOTS = process.env.QA_SHOTS || "";
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const DESIGNS = ["facet", "sentinel", "navygold", "paper"];
const THEMES = ["dark", "light"];
const ROUTES = ["/", "/services", "/products", "/products/fs-erp", "/projects", "/team", "/contact", "/get-quote", "/security", "/privacy", "/design-lab"];
const noise = (t) => /ERR_FAILED|ERR_BLOCKED|Failed to load resource|net::|spline|WebGL|fonts\.g/i.test(t);

(async () => {
  const browser = await chromium.launch();
  const problems = [];
  let checked = 0;
  for (const design of DESIGNS) {
    for (const theme of THEMES) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, bypassCSP: true });
      await ctx.addInitScript(([d, t]) => { try { localStorage.setItem("tophcomm-design", d); localStorage.setItem("tophcomm-theme", t); } catch {} }, [design, theme]);
      await ctx.route((u) => !u.href.startsWith(BASE) && !u.href.startsWith("data:") && !u.href.startsWith("blob:"), (r) => r.abort());
      const page = await ctx.newPage();
      const errs = [];
      page.on("console", (m) => m.type() === "error" && !noise(m.text()) && errs.push(m.text()));
      page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
      for (const route of ROUTES) {
        await page.goto(BASE + route, { waitUntil: "load" });
        await page.waitForTimeout(500);
        const attrs = await page.evaluate(() => ({ d: document.documentElement.dataset.design, t: document.documentElement.dataset.theme, meta: document.querySelector('meta[name="theme-color"]').content }));
        if (attrs.d !== design || attrs.t !== theme) problems.push(`${design}/${theme} ${route}: html attrs are ${attrs.d}/${attrs.t}`);
        await page.addScriptTag({ content: AXE });
        const res = await page.evaluate(async () => await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] }));
        for (const v of res.violations) problems.push(`${design}/${theme} ${route}: axe ${v.id} (${v.nodes.length}) ${v.nodes.slice(0, 2).map((n) => n.target.join(" ") + " :: " + (n.any[0] && n.any[0].message || "")).join(" | ").slice(0, 300)}`);
        const sw = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (sw > 1) problems.push(`${design}/${theme} ${route}: horizontal overflow ${sw}px`);
        if (SHOTS && ["/", "/design-lab", "/products", "/contact"].includes(route)) {
          fs.mkdirSync(SHOTS, { recursive: true });
          await page.screenshot({ path: path.join(SHOTS, `${design}-${theme}-${route === "/" ? "home" : route.slice(1).replace(/\//g, "_")}.png`), fullPage: route !== "/" });
        }
        checked++;
      }
      if (errs.length) problems.push(`${design}/${theme}: console errors: ${[...new Set(errs)].slice(0, 3).join(" || ")}`);
      await ctx.close();
    }
  }
  await browser.close();
  console.log(`checked ${checked} page states (${DESIGNS.length} designs x ${THEMES.length} themes x ${ROUTES.length} routes)`);
  if (problems.length) { console.log("PROBLEMS:\n" + problems.join("\n")); process.exit(1); }
  console.log("designs sweep: clean");
})();
