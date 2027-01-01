// Static route shells: every sitemap route must be served as its own HTML file whose title, description and
// canonical already match what the page renders once the app has started (guards against drift with src/lib/route-meta.ts).
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = process.env.QA_BASE || "http://localhost:4173";
let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? "  | " + detail : "")); ok ? pass++ : fail++; };
const routes = [...fs.readFileSync("public/sitemap.xml", "utf8").matchAll(/<loc>https:\/\/tophcomm\.systems([^<]*)<\/loc>/g)].map((m) => m[1] || "/");
const attr = (h, re) => (h.match(re) || [])[1];
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext();
  await ctx.route("**/*", (r) => { const u = r.request().url(); return u.startsWith(BASE) || u.startsWith("data:") ? r.continue() : r.abort(); });
  const p = await ctx.newPage();
  const drift = [];
  for (const r of routes) {
    const res = await fetch(BASE + (r === "/" ? r : r + "/")); // GitHub Pages redirects /about to /about/
    const raw = await res.text();
    const sTitle = attr(raw, /<title>([^<]*)<\/title>/);
    const sDesc = attr(raw, /name="description"\s+content="([^"]*)"/);
    const sCanon = attr(raw, /rel="canonical" href="([^"]*)"/);
    await p.goto(BASE + r, { waitUntil: "load" });
    await p.waitForSelector("main, h1", { timeout: 15000 });
    await p.waitForTimeout(400);
    const live = await p.evaluate(() => ({
      title: document.title,
      desc: document.querySelector('meta[name="description"]')?.content,
      canon: document.querySelector('link[rel="canonical"]')?.href,
    }));
    const dec = (s) => (s || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&lt;/g, "<");
    if (res.status !== 200) drift.push(`${r}: HTTP ${res.status}`);
    if (r !== "/" && dec(sTitle) !== live.title) drift.push(`${r}: title "${dec(sTitle)}" vs "${live.title}"`);
    if (r !== "/" && dec(sDesc) !== live.desc) drift.push(`${r}: description differs`);
    if (sCanon !== live.canon && !(r === "/" && live.canon === "https://tophcomm.systems/")) drift.push(`${r}: canonical ${sCanon} vs ${live.canon}`);
  }
  check(`all ${routes.length} routes: shell answers 200 and matches the rendered title, description and canonical`, drift.length === 0, drift.slice(0, 6).join(" ; "));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
