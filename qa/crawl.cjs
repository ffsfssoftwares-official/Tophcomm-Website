const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const BASE = process.env.QA_BASE || "http://localhost:4173";
const THEME = process.env.QA_THEME === "light" ? "light" : "dark"; // Facet: dark default, light optional
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const ROUTES = [
  "/", "/about", "/services", "/products", "/products/fs-erp", "/solutions", "/projects", "/team",
  "/insights", "/contact", "/get-quote", "/downloads", "/security", "/privacy", "/terms", "/cookies",
  "/services/telecom-infrastructure-services", "/services/network-deployment-optimization",
  "/services/enterprise-software-development", "/services/erp-implementation-integration",
  "/services/cybersecurity-compliance-advisory", "/services/project-program-management",
  "/products/fs-project-costing", "/products/fs-procurement", "/products/fs-inventory",
  "/products/fs-accounting", "/products/fs-document-control", "/products/fs-reporting",
  "/insights/choosing-an-erp-for-construction", "/insights/why-static-first-is-a-security-advantage",
  "/insights/telecom-rollout-readiness-checklist", "/this-page-does-not-exist", "/products/nope", "/projects/nope",
];
const WIDTHS = [360, 768, 1024, 1440, 1920];
const AXE_ROUTES = ["/", "/services", "/services/telecom-infrastructure-services", "/products", "/products/fs-erp", "/solutions", "/projects", "/about", "/team", "/insights", "/insights/choosing-an-erp-for-construction", "/contact", "/get-quote", "/downloads", "/security", "/privacy", "/this-page-does-not-exist"];

// External hosts are unreachable in the sandbox: block them so pages settle quickly.
const isExternal = (u) => !u.startsWith(BASE) && !u.startsWith("data:") && !u.startsWith("blob:");
const noise = (t) => /ERR_FAILED|ERR_BLOCKED|Failed to load resource|net::|spline|WebGL|fonts\.g/i.test(t);

(async () => {
  const browser = await chromium.launch();
  // Every context in this run starts with the chosen stored theme.
  const origNewContext = browser.newContext.bind(browser);
  browser.newContext = async (opts) => {
    const c = await origNewContext(opts);
    await c.addInitScript((t) => { try { localStorage.setItem("tophcomm-theme", t); } catch {} }, THEME);
    return c;
  };
  console.log("theme under test:", THEME);
  const results = { errors: [], structure: [], overflow: [], axe: [] };

  // ---------- A. structure + console errors (1440) ----------
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.route("**/*", (r) => (isExternal(r.request().url()) ? r.abort() : r.continue()));
    for (const route of ROUTES) {
      const page = await ctx.newPage();
      const errs = [];
      page.on("pageerror", (e) => errs.push("pageerror: " + e.message));
      page.on("console", (m) => { if (m.type() === "error" && !noise(m.text())) errs.push("console: " + m.text()); });
      await page.goto(BASE + route, { waitUntil: "domcontentloaded" });
      await page.waitForSelector("main h1", { timeout: 8000 }).catch(() => errs.push("no h1 rendered"));
      await page.waitForTimeout(250);
      const info = await page.evaluate(() => ({
        h1: document.querySelectorAll("h1").length,
        title: document.title,
        desc: document.querySelector('meta[name="description"]')?.content?.length ?? 0,
        canonical: document.querySelector('link[rel="canonical"]')?.href ?? "",
        lang: document.documentElement.lang,
        imgsNoAlt: [...document.images].filter((i) => !i.hasAttribute("alt")).length,
        h1text: document.querySelector("h1")?.textContent?.trim().slice(0, 50),
      }));
      results.structure.push({ route, ...info });
      if (errs.length) results.errors.push({ route, errs });
      await page.close();
    }
    await ctx.close();
  }

  // ---------- B. horizontal overflow at 5 widths ----------
  for (const w of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
    await ctx.route("**/*", (r) => (isExternal(r.request().url()) ? r.abort() : r.continue()));
    const page = await ctx.newPage();
    for (const route of ROUTES) {
      await page.goto(BASE + route, { waitUntil: "domcontentloaded" });
      await page.waitForSelector("main h1", { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(120);
      const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      if (o.sw > o.cw + 1) results.overflow.push({ w, route, sw: o.sw, cw: o.cw });
      // The primary nav must fit without overlap at every width (flex-shrink hides overlap from scrollWidth).
      if (route === "/products") {
        const bad = await page.evaluate(() => {
          const els = [...document.querySelector('nav[aria-label="Primary"]').children].filter((e) => getComputedStyle(e).display !== "none");
          const vw = document.documentElement.clientWidth;
          // Use the painted extent of each group (its widest descendant), because flex-shrink can squeeze the box while text spills out.
          const ext = els.map((e) => { const r = e.getBoundingClientRect(); let right = r.right; e.querySelectorAll("*").forEach((d) => { const x = d.getBoundingClientRect(); if (x.width && x.right > right) right = x.right; }); return { left: r.left, right }; });
          return ext.some((r, i) => r.right > vw + 1 || r.left < -1 || (i > 0 && r.left < ext[i - 1].right - 1));
        });
        if (bad) results.overflow.push({ w, route, nav: "overlaps or overflows" });
      }
      // Exactly one canonical and one meta description per page.
      if (w === 1440) {
        const dup = await page.evaluate(() => ({ c: document.querySelectorAll("link[rel=canonical]").length, d: document.querySelectorAll("meta[name=description]").length }));
        if (dup.c !== 1 || dup.d !== 1) results.overflow.push({ w, route, duplicates: dup });
      }
    }
    await ctx.close();
  }

  // ---------- C. axe-core (1440 + 390 on a subset) ----------
  for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const ctx = await browser.newContext({ viewport: vp, bypassCSP: true });
    await ctx.route("**/*", (r) => (isExternal(r.request().url()) ? r.abort() : r.continue()));
    const page = await ctx.newPage();
    for (const route of AXE_ROUTES) {
      await page.goto(BASE + route, { waitUntil: "domcontentloaded" });
      await page.waitForSelector("main h1", { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(1500); // let fade-up animations finish so contrast is measured on final colours
      await page.addScriptTag({ content: AXE });
      const res = await page.evaluate(async () =>
        // eslint-disable-next-line no-undef
        axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] } }),
      );
      for (const v of res.violations) {
        if (["serious", "critical", "moderate"].includes(v.impact))
          results.axe.push({ vp: vp.width, route, id: v.id, impact: v.impact, n: v.nodes.length, sample: v.nodes[0]?.html?.slice(0, 140), target: v.nodes[0]?.target?.join(" ") });
      }
    }
    await ctx.close();
  }

  fs.mkdirSync(path.join(__dirname, ".out"), { recursive: true });
  fs.writeFileSync(path.join(__dirname, ".out", "crawl-results.json"), JSON.stringify(results, null, 2));

  // ---------- summary ----------
  const bad = results.structure.filter((s) => s.h1 !== 1 || !s.title || s.desc < 50 || !s.canonical || s.lang !== "en" || s.imgsNoAlt);
  console.log(`routes checked: ${results.structure.length}`);
  console.log(`structure problems: ${bad.length}`);
  bad.forEach((b) => console.log("  ", JSON.stringify(b)));
  console.log(`console/page errors: ${results.errors.length}`);
  results.errors.forEach((e) => console.log("  ", e.route, e.errs.join(" | ").slice(0, 300)));
  console.log(`overflow problems: ${results.overflow.length}`);
  results.overflow.slice(0, 20).forEach((o) => console.log("  ", JSON.stringify(o)));
  console.log(`axe violations (moderate+): ${results.axe.length}`);
  process.exitCode = (bad.length || results.errors.length || results.overflow.length || results.axe.length) ? 1 : 0;
  const grouped = {};
  results.axe.forEach((a) => { const k = a.id + " [" + a.impact + "]"; (grouped[k] ||= []).push(a); });
  Object.entries(grouped).forEach(([k, arr]) => {
    console.log("  " + k + " x" + arr.length + " e.g. " + arr[0].route + " @" + arr[0].vp + " " + arr[0].target);
    console.log("      " + (arr[0].sample || ""));
  });
  await browser.close();
})();
