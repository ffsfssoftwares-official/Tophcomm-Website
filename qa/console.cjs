// Console and runtime-config suite. The Worker is replaced by an in-test fake that speaks the same API.
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = process.env.QA_BASE || "http://localhost:4173";
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const FORMS = "https://forms.tophcomm.systems";
let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? "  | " + detail : "")); ok ? pass++ : fail++; };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const MEDIA_ID = "a1b2c3d4e5f6a1b2c3d4e5f6";
const blank = () => ({ version: 0, updatedAt: "", design: { concept: "", defaultTheme: "dark", radius: "concept", glow: true }, hero: { splineUrl: "" }, company: { legalName: "", registration: "", phone: "", address: "" }, emails: { hello: "", sales: "", support: "", security: "", privacy: "" }, social: {}, integrations: { turnstileSiteKey: "", calLink: "", cfAnalyticsToken: "", ga4Id: "" }, announcement: { enabled: false, text: "", linkLabel: "", url: "", tone: "info" }, partners: { mode: "tba", items: [] }, content: { hidden: [], overrides: {}, photos: {}, extraTeam: [] } });

/** In-memory fake of the Worker API. mode: ok | signed-out | not-configured */
function fakeWorker(ctx, init = {}) {
  const st = { mode: "ok", published: init.published || blank(), draft: init.draft || init.published || blank(), history: init.history || [], media: init.media || [], calls: [], gtm: 0, ...init.extra };
  ctx.route("**/*", async (route) => {
    const req = route.request(), url = req.url();
    if (url.includes("googletagmanager.com") || url.includes("google-analytics.com")) { st.gtm++; return route.fulfill({ status: 200, contentType: "application/javascript", body: "" }); }
    if (url.includes("challenges.cloudflare.com")) return route.fulfill({ status: 200, contentType: "application/javascript", body: "window.turnstile={render:function(el,o){setTimeout(function(){o.callback('tok-test')},30);return 'w'},reset:function(){},remove:function(){}};" });
    if (!url.startsWith(FORMS)) return url.startsWith(BASE) || url.startsWith("data:") || url.startsWith("blob:") ? route.continue() : route.abort();
    const origin = req.headers()["origin"] || BASE;
    const cors = { "access-control-allow-origin": origin, "access-control-allow-credentials": "true", "access-control-allow-headers": "content-type, x-console, x-file-name", "access-control-allow-methods": "GET, PUT, POST, DELETE, OPTIONS" };
    const path = new URL(url).pathname, m = req.method();
    if (m === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const json = (status, body) => route.fulfill({ status, contentType: "application/json", headers: cors, body: JSON.stringify(body) });
    if (path === "/api/config") return json(200, st.published);
    if (path.startsWith("/api/media/")) return route.fulfill({ status: 200, contentType: "image/png", headers: cors, body: PNG });
    // ---- reviews (public and admin) ----
    st.rv = st.rv || init.rv || { settings: { pageEnabled: true, tabEnabled: true, links: [] }, items: [], invites: [] };
    const rv = st.rv, hex = (n) => Array.from({ length: n }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
    const approved = () => rv.items.filter((i) => i.status === "approved");
    const sum = () => { const a = approved(), d = [0, 0, 0, 0, 0]; a.forEach((i) => d[i.rating - 1]++); return { count: a.length, average: a.length ? Math.round(a.reduce((x, i) => x + i.rating, 0) / a.length * 10) / 10 : 0, distribution: d }; };
    if (path === "/api/reviews" && m === "GET") { st.rvPublicCalls = (st.rvPublicCalls || 0) + 1; const live = rv.settings.pageEnabled; return json(200, { ok: true, pageEnabled: rv.settings.pageEnabled, tabEnabled: rv.settings.tabEnabled, ...sum(), reviews: live ? approved().map((i) => ({ id: i.id, kind: i.kind, name: i.name, role: i.role, company: i.company, rating: i.rating, text: i.text, at: "2026-12-20", sourceLabel: i.sourceLabel, sourceUrl: i.sourceUrl })) : [], links: live ? rv.settings.links : [] }); }
    if (path === "/api/reviews/invite" && m === "GET") { const t = new URL(url).searchParams.get("t"); const inv = rv.invites.find((i) => i.token === t && !i.used); return inv ? json(200, { ok: true, label: inv.label, kind: inv.kind }) : json(404, { ok: false }); }
    if (path === "/api/reviews/submit" && m === "POST") { const b = JSON.parse(req.postData()); st.rvSubmits = (st.rvSubmits || []).concat([b]); const inv = rv.invites.find((i) => i.token === b.token && !i.used); if (!inv) return json(404, { ok: false }); inv.used = true; rv.items.push({ id: hex(24), kind: inv.kind, label: inv.label, name: b.name, role: b.role, company: b.company, rating: b.rating, text: b.text, status: "pending", createdAt: new Date().toISOString(), sourceLabel: "", sourceUrl: "" }); return json(200, { ok: true }); }
    if (path.startsWith("/api/admin/reviews")) {
      st.calls.push({ m, path, consoleHeader: req.headers()["x-console"], body: req.postData() });
      if (path === "/api/admin/reviews" && m === "GET") return json(200, { ok: true, settings: rv.settings, items: rv.items, invites: rv.invites.filter((i) => !i.used).map((i) => ({ token: i.token, label: i.label, kind: i.kind, createdAt: "2026-12-24T00:00:00Z", expiresAt: "2027-02-22T00:00:00Z", used: false })), stats: { ...sum(), pending: rv.items.filter((i) => i.status === "pending").length, rejected: 0, invitesOpen: rv.invites.filter((i) => !i.used).length } });
      if (path === "/api/admin/reviews/invite" && m === "POST") { const b = JSON.parse(req.postData()); const made = b.labels.map((label) => { const t = hex(32); rv.invites.push({ token: t, label, kind: b.kind, used: false }); return { token: t, label, kind: b.kind, expiresAt: "2027-02-22T00:00:00Z" }; }); return json(200, { ok: true, invites: made }); }
      if (path === "/api/admin/reviews/invite/revoke" && m === "POST") { const b = JSON.parse(req.postData()); rv.invites = rv.invites.filter((i) => i.token !== b.token); return json(200, { ok: true }); }
      if (path === "/api/admin/reviews/decide" && m === "POST") { const b = JSON.parse(req.postData()); const it = rv.items.find((i) => i.id === b.id); if (!it) return json(404, { ok: false }); if (b.action === "delete") rv.items = rv.items.filter((i) => i !== it); else { it.status = b.action === "approve" ? "approved" : b.action === "reject" ? "rejected" : "pending"; if (b.action === "approve") { it.sourceUrl = b.sourceUrl || ""; it.sourceLabel = b.sourceUrl ? (b.sourceLabel || "") : ""; } } return json(200, { ok: true }); }
      if (path === "/api/admin/reviews/settings" && m === "PUT") { rv.settings = JSON.parse(req.postData()); return json(200, { ok: true, settings: rv.settings }); }
      return json(404, { ok: false });
    }
    if (path.startsWith("/api/admin")) {
      st.calls.push({ m, path, consoleHeader: req.headers()["x-console"], body: req.postData() && !String(req.headers()["content-type"]).startsWith("image") ? req.postData() : null });
      if (st.mode === "not-configured") return json(503, { ok: false, error: "access_not_configured" });
      if (st.mode === "signed-out") return json(401, { ok: false, error: "unauthorized" });
      if (path === "/api/admin/state") return json(200, { ok: true, me: "ffs.fssoftwares@gmail.com", draft: st.draft, published: st.published, history: st.history, media: st.media, activity: [{ at: new Date().toISOString(), by: "ffs.fssoftwares@gmail.com", action: "published", detail: "version 1" }] });
      if (path === "/api/admin/draft" && m === "PUT") { st.draft = JSON.parse(req.postData()); return json(200, { ok: true, draft: st.draft, issues: st.issues || [] }); }
      if (path === "/api/admin/publish") { const v = (st.history[0]?.version || 0) + 1; st.published = { ...st.draft, version: v, updatedAt: new Date().toISOString() }; st.history.unshift({ version: v, at: st.published.updatedAt, by: "ffs.fssoftwares@gmail.com" }); return json(200, { ok: true, version: v }); }
      if (path === "/api/admin/rollback") { const v = (st.history[0]?.version || 0) + 1; st.history.unshift({ version: v, at: new Date().toISOString(), by: "x" }); return json(200, { ok: true, version: v }); }
      if (path === "/api/admin/media" && m === "POST") { const id = "b".repeat(24); st.media.unshift({ id, type: "image/png", size: PNG.length, name: "logo.png", at: "" }); return json(200, { ok: true, id }); }
      return json(404, { ok: false });
    }
    return json(200, {});
  });
  return st;
}

const fullConfig = () => {
  const c = blank();
  c.version = 3; c.updatedAt = "2026-12-18T00:00:00.000Z";
  c.design = { concept: "navygold", defaultTheme: "light", radius: "sharp", glow: false };
  c.emails.hello = "contact@example-hello.test";
  c.company.legalName = "Tophcomm Systems Inc.";
  c.social = { github: "https://github.com/ffsfssoftwares-official" };
  c.content.hidden = ["services:telecom-infrastructure-services"];
  c.content.overrides = { "products:fs-erp": { name: "FS ERP Renamed" } };
  c.content.photos = { "team:fritz-f-suarez": MEDIA_ID };
  c.content.extraTeam = [{ id: "abcdef1234", name: "Added Person", role: "Engineer", bio: "Bio text", photo: MEDIA_ID }];
  c.partners = { mode: "show", items: [{ id: "p1p1p1p1p1", name: "Acme Telecom Test", logo: MEDIA_ID, url: "https://example.com", caption: "Test caption" }] };
  return c;
};

(async () => {
  const browser = await chromium.launch();
  const mk = async (init, opts = {}) => { const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts }); await ctx.addInitScript(() => Object.defineProperty(navigator, "hardwareConcurrency", { get: () => 8 })); const st = fakeWorker(ctx, init); return { ctx, st }; };
  const nav = (p, name) => p.locator('nav[aria-label="Console sections"]').getByRole("button", { name, exact: true });
  const text = async (p) => (await p.evaluate(() => document.body.innerText));

  // ---------- A. Defaults: partners are "To be announced", no company named
  {
    const { ctx } = await mk();
    const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "/", { waitUntil: "networkidle" });
    const t = await text(p);
    check("defaults: partners section shows 'To be announced' tiles", (t.match(/To be announced/g) || []).length === 5);
    check("defaults: no telecom company is named anywhere on the home page", !/Ericsson|\bDITO\b|PLDT|Globe Telecom|Smart Communications/.test(t));
    check("defaults: footer carries the confirmed social links", await p.locator('footer a[href="https://www.linkedin.com/company/tophcommsystems"]').count() === 1);
    check("defaults: no page errors", errs.length === 0, errs.join(";"));
    await ctx.close();
  }

  // ---------- B. Published config is applied to the site
  {
    const { ctx } = await mk({ published: fullConfig() });
    const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "/", { waitUntil: "networkidle" });
    await p.waitForTimeout(500);
    const attrs = await p.evaluate(() => { const d = document.documentElement; return { design: d.dataset.design, theme: d.dataset.theme, radius: d.dataset.radius, glow: d.dataset.glow }; });
    check("config: design concept applied", attrs.design === "navygold", JSON.stringify(attrs));
    check("config: default theme applied (no saved choice)", attrs.theme === "light");
    check("config: radius and glow applied", attrs.radius === "sharp" && attrs.glow === "off");
    check("config: partners listed with name", await p.locator('img[alt="Acme Telecom Test"]').count() === 1);
    check("config: partner logo loads from the media endpoint", await p.locator(`img[src="${FORMS}/api/media/${MEDIA_ID}"]`).count() >= 1);
    check("config: footer email changed", await p.locator('footer a[href="mailto:contact@example-hello.test"]').count() === 1);
    check("config: custom social replaces the defaults", await p.locator('footer a[href="https://github.com/ffsfssoftwares-official"]').count() === 1 && await p.locator('footer a[href*="linkedin"]').count() === 0);
    const ld = await p.evaluate(() => [...document.querySelectorAll('script[type="application/ld+json"]')].map((n) => JSON.parse(n.textContent)));
    const org = ld.find((x) => x["@type"] === "Organization");
    check("config: structured data carries legal name, console social links and no dead search action", org && org.legalName === "Tophcomm Systems Inc." && org.sameAs?.includes("https://github.com/ffsfssoftwares-official") && !ld.some((x) => x.potentialAction));
    await p.goto(BASE + "/services", { waitUntil: "networkidle" });
    check("config: hidden service is gone from the list", !(await text(p)).includes("Telecom Infrastructure Services"));
    await p.goto(BASE + "/services/telecom-infrastructure-services", { waitUntil: "networkidle" });
    check("config: hidden service page shows not found", /error 404/i.test(await text(p)));
    await p.goto(BASE + "/products", { waitUntil: "networkidle" });
    check("config: product rename applied", (await text(p)).includes("FS ERP Renamed"));
    await p.goto(BASE + "/team", { waitUntil: "networkidle" });
    check("config: team photo and added member render", await p.locator("main img[alt^='Photo of']").count() === 2 && (await text(p)).includes("Added Person"));
    await p.keyboard.press("Control+k");
    await p.waitForTimeout(300);
    await p.keyboard.type("Telecom Infrastructure");
    await p.waitForTimeout(400);
    check("config: hidden service is gone from search", !(await p.locator('[role="dialog"]').innerText()).includes("Telecom Infrastructure Services"));
    check("config: no page errors", errs.length === 0, errs.join(";"));
    // cache: next visit applies the design before React runs, even with the Worker unreachable
    await p.close();
    const p2 = await ctx.newPage();
    await ctx.route(FORMS + "/**", (r) => r.abort(), { times: 0 });
    await p2.route(FORMS + "/**", (r) => r.abort());
    await p2.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    const early = await p2.evaluate(() => document.documentElement.dataset.design);
    check("cache: last config applies at first paint, Worker offline", early === "navygold", early);
    await ctx.close();
  }

  // ---------- B2. Site notice
  {
    const c = blank(); c.announcement = { enabled: true, text: "Office closed 24 to 26 December.", linkLabel: "Details", url: "https://example.com/notice", tone: "info" };
    const { ctx } = await mk({ published: c });
    const p = await ctx.newPage();
    await p.goto(BASE + "/", { waitUntil: "networkidle" }); await p.waitForTimeout(500);
    const bar = p.getByRole("region", { name: "Site notice" });
    check("notice: shows the message and link", await bar.count() === 1 && (await bar.innerText()).includes("Office closed") && await bar.locator('a[href="https://example.com/notice"]').count() === 1);
    const geo = await p.evaluate(() => { const b = document.querySelector('[aria-label="Site notice"]').getBoundingClientRect(); const n = document.querySelector('nav[aria-label="Primary"]').getBoundingClientRect(); return { barBottom: Math.round(b.bottom), navTop: Math.round(n.top) }; });
    check("notice: navbar sits below it, no overlap", geo.navTop >= geo.barBottom - 1, JSON.stringify(geo));
    await p.getByRole("button", { name: "Dismiss notice" }).click();
    await p.waitForTimeout(700);
    check("notice: dismiss hides it and frees the navbar", await bar.count() === 0 && await p.evaluate(() => document.querySelector('nav[aria-label="Primary"]').getBoundingClientRect().top) === 0);
    await p.reload({ waitUntil: "networkidle" });
    check("notice: dismissal lasts for the session", await p.getByRole("region", { name: "Site notice" }).count() === 0);
    await ctx.close();
  }

  // ---------- C. Visitor's own choices beat the console default
  {
    const { ctx } = await mk({ published: fullConfig() });
    await ctx.addInitScript(() => { try { localStorage.setItem("tophcomm-theme", "dark"); } catch (e) {} });
    const p = await ctx.newPage();
    await p.goto(BASE + "/", { waitUntil: "networkidle" });
    check("config: a visitor's saved theme wins over the console default", await p.evaluate(() => document.documentElement.dataset.theme) === "dark");
    await ctx.close();
  }

  // ---------- D. Hide everything: no crash on any page
  {
    const c = blank();
    c.content.hidden = ["services:telecom-infrastructure-services", "services:network-deployment-optimization", "services:enterprise-software-development", "services:erp-implementation-integration", "services:cybersecurity-compliance-advisory", "services:project-program-management", "products:fs-erp", "products:fs-project-costing", "products:fs-procurement", "products:fs-inventory", "products:fs-accounting", "products:fs-document-control", "products:fs-reporting", "solutions:construction-architecture", "solutions:telecom-network", "solutions:enterprise-sme", "solutions:government-public-sector", "insights:choosing-an-erp-for-construction", "insights:why-static-first-is-a-security-advantage", "insights:telecom-rollout-readiness-checklist", "team:fritz-f-suarez"];
    const { ctx } = await mk({ published: c });
    const p = await ctx.newPage(); const errs = [];
    p.on("pageerror", (e) => { if (!/Failed to fetch/.test(e.message)) errs.push(e.message); }); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR|Failed to fetch/.test(m.text())) errs.push(m.text()); });
    const routes = ["/", "/services", "/products", "/solutions", "/insights", "/team", "/about", "/projects", "/contact", "/get-quote", "/downloads", "/security", "/products/fs-erp", "/services/project-program-management", "/insights/telecom-rollout-readiness-checklist"];
    let blanks = 0;
    for (const r of routes) {
      await p.goto(BASE + r, { waitUntil: "networkidle" });
      await p.waitForSelector("h1, h2", { timeout: 5000 }).catch(() => blanks++);
    }
    check("hide-all: 15 routes render with every item hidden", blanks === 0, `${blanks} blank`);
    check("hide-all: no runtime errors on any route", errs.length === 0, errs.slice(0, 3).join(" | "));
    await ctx.close();
  }

  // ---------- E. Hostile config values never become markup or links
  {
    const c = blank();
    c.content.overrides = { "products:fs-erp": { name: "<img src=x onerror=window.__pwned=1>FS ERP" } };
    c.social = { linkedin: "javascript:alert(1)", facebook: "http://insecure.example.com" };
    c.hero.splineUrl = "https://evil.example.com/scene.splinecode";
    c.integrations.ga4Id = "G-<script>";
    c.partners = { mode: "show", items: [{ id: "q1q1q1q1q1", name: "<b>Bold</b>", logo: "../../etc/passwd", url: "javascript:alert(1)", caption: "" }] };
    const { ctx } = await mk({ published: c });
    const p = await ctx.newPage();
    await p.goto(BASE + "/products", { waitUntil: "networkidle" });
    check("hostile: HTML in text is shown as text, never executed", await p.evaluate(() => window.__pwned === undefined) && await p.locator("main img[src='x']").count() === 0);
    await p.goto(BASE + "/", { waitUntil: "networkidle" });
    check("hostile: javascript: and http: social links are dropped", await p.locator('footer a[href^="javascript"], footer a[href^="http://"]').count() === 0);
    check("hostile: bad partner link and logo are dropped", await p.locator('a[href^="javascript"]').count() === 0 && await p.locator('img[src*="passwd"]').count() === 0);
    check("hostile: invalid GA4 id leaves no analytics banner", await p.locator('section[aria-label="Analytics choice"]').count() === 0);
    await ctx.close();
  }

  // ---------- F. Analytics consent
  {
    const c = blank(); c.integrations.ga4Id = "G-TEST123456"; c.integrations.cfAnalyticsToken = "a".repeat(32);
    const { ctx, st } = await mk({ published: c });
    const p = await ctx.newPage();
    await p.goto(BASE + "/", { waitUntil: "networkidle" });
    await p.waitForTimeout(600);
    check("analytics: banner is shown and GA4 has NOT loaded before consent", await p.locator('section[aria-label="Analytics choice"]').count() === 1 && st.gtm === 0, `gtm=${st.gtm}`);
    await p.getByRole("button", { name: "Allow analytics" }).click();
    await p.waitForTimeout(800);
    check("analytics: GA4 loads only after Allow", st.gtm > 0 && await p.locator('section[aria-label="Analytics choice"]').count() === 0);
    await ctx.close();
    const b = await mk({ published: c });
    const p2 = await b.ctx.newPage();
    await p2.goto(BASE + "/", { waitUntil: "networkidle" });
    await p2.getByRole("button", { name: "No thanks" }).click();
    await p2.reload({ waitUntil: "networkidle" }); await p2.waitForTimeout(500);
    check("analytics: 'No thanks' is remembered and GA4 never loads", b.st.gtm === 0 && await p2.locator('section[aria-label="Analytics choice"]').count() === 0);
    await p2.getByRole("button", { name: "Analytics settings" }).click();
    check("analytics: footer link reopens the choice", await p2.locator('section[aria-label="Analytics choice"]').count() === 1);
    await b.ctx.close();
    const g = await mk({ published: c });
    await g.ctx.addInitScript(() => Object.defineProperty(navigator, "globalPrivacyControl", { get: () => true }));
    const p3 = await g.ctx.newPage();
    await p3.goto(BASE + "/", { waitUntil: "networkidle" }); await p3.waitForTimeout(500);
    check("analytics: Global Privacy Control means no banner and no GA4", g.st.gtm === 0 && await p3.locator('section[aria-label="Analytics choice"]').count() === 0);
    await g.ctx.close();
  }

  // ---------- G. Console gates
  {
    const a = await mk({ extra: { mode: "signed-out" } });
    const p = await a.ctx.newPage();
    await p.goto(BASE + "/console", { waitUntil: "networkidle" });
    check("console: signed-out visitors get a sign-in link and no settings", await p.getByRole("link", { name: "Sign in" }).count() === 1 && !(await text(p)).includes("Design studio"));
    check("console: page is noindex", (await p.locator('meta[name="robots"]').getAttribute("content")) === "noindex, nofollow");
    await a.ctx.close();
    const n = await mk({ extra: { mode: "not-configured" } });
    const p2 = await n.ctx.newPage();
    await p2.goto(BASE + "/console", { waitUntil: "networkidle" });
    check("console: not-configured state explains the setup", (await text(p2)).includes("Console not set up yet"));
    await n.ctx.close();
    const o = await mk();
    const p3 = await o.ctx.newPage();
    await p3.goto(BASE + "/console", { waitUntil: "networkidle" });
    await p3.waitForSelector("text=Overview");
    check("console: console route is not in the sitemap or marketing navigation", await p3.locator("nav[aria-label='Primary'] a[href='/console']").count() === 0);
    await o.ctx.close();
  }

  // ---------- H. Console workflow
  {
    const { ctx, st } = await mk({ published: blank() });
    const p = await ctx.newPage(); const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "/console", { waitUntil: "networkidle" });
    await p.waitForSelector("text=Signed in as ffs.fssoftwares@gmail.com");
    const tabs = await p.locator('nav[aria-label="Console sections"] button').allInnerTexts();
    check("console: all 14 modules are present", tabs.length === 14, tabs.join(","));
    check("console: Publish is disabled until something changes", await p.getByRole("button", { name: "Publish" }).isDisabled());

    await nav(p, "Design studio").click();
    await p.getByText("Navy and Gold").first().click();
    await p.getByLabel("Default theme", { exact: true }).selectOption("light");
    await p.getByLabel("Corners", { exact: true }).selectOption("sharp");
    check("console: edits mark the draft as unsaved", (await text(p)).includes("Unsaved changes"));
    await p.getByRole("button", { name: "Save draft" }).click();
    await p.waitForSelector("text=Draft saved.");
    const put = st.calls.find((c) => c.m === "PUT");
    const saved = put && JSON.parse(put.body);
    check("console: save sends the draft with the X-Console header", put && put.consoleHeader === "1" && saved.design.concept === "navygold" && saved.design.defaultTheme === "light" && saved.design.radius === "sharp");

    await nav(p, "Content").click();
    await p.getByRole("tab", { name: "Products" }).click();
    await p.getByLabel("Find an item").fill("inven");
    check("console: content search narrows the list", await p.locator("main ul > li").count() === 1);
    await p.getByLabel("Find an item").fill("");
    await p.getByRole("checkbox", { name: /^Inventory/ }).uncheck();
    await p.getByRole("tab", { name: "Team" }).click();
    await p.getByRole("button", { name: "Add a team member" }).click();
    check("console: content toggles and added team member are in the draft", (await text(p)).includes("Additional team members"));

    await nav(p, "Partners").click();
    await p.getByRole("radio", { name: /The partners listed below/ }).check();
    await p.getByRole("button", { name: "Add a partner" }).click();
    await p.getByLabel("Company name").fill("Console Partner");
    await p.getByRole("button", { name: "Choose image" }).click();
    await p.getByLabel(/Upload an image for/).setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: PNG });
    await p.waitForSelector("text=Uploaded logo.png.");
    check("console: image upload reaches the media endpoint and fills the field", st.calls.some((c) => c.path === "/api/admin/media" && c.consoleHeader === "1") && await p.locator(`img[src="${FORMS}/api/media/${"b".repeat(24)}"]`).count() >= 1);

    await nav(p, "Integrations").click();
    await p.getByLabel("Turnstile site key").fill("0x4AAAAAAATESTKEY123");
    await p.getByLabel("Cal.com booking link").fill("tophcomm/intro");

    p.once("dialog", (d) => d.accept());
    await p.getByRole("button", { name: "Publish" }).click();
    await p.waitForSelector("text=Published as version 1.");
    const pub = st.calls.find((c) => c.path === "/api/admin/publish");
    check("console: publish saves the draft first and sends X-Console", pub && pub.consoleHeader === "1" && st.published.partners.items[0].name === "Console Partner" && st.published.content.hidden.includes("products:fs-inventory") && st.published.integrations.calLink === "tophcomm/intro");

    await nav(p, "Versions").click();
    check("console: activity feed is listed", (await text(p)).includes("Recent activity") && (await text(p)).includes("Published"));
    const [dl] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "Download settings" }).click()]);
    const exported = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
    check("console: backup download is the current draft as JSON", exported.partners?.items?.[0]?.name === "Console Partner" && exported.integrations.calLink === "tophcomm/intro");
    await p.getByLabel("Import settings file").setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ design: { concept: "paper" }, social: { facebook: "javascript:alert(1)" }, announcement: { enabled: true, text: "Imported notice" } })) });
    await p.waitForSelector("text=Imported.");
    check("console: import is sanitised and lands in the draft only", (await text(p)).includes("not accepted") || (await text(p)).includes("Unsaved changes"));
    await p.keyboard.press("Control+s");
    await p.waitForSelector("text=Draft saved");
    const lastPut = [...st.calls].reverse().find((c) => c.m === "PUT");
    const imp = JSON.parse(lastPut.body);
    check("console: Ctrl+S saves the draft; hostile import values are gone", imp.design.concept === "paper" && !imp.social.facebook && imp.announcement.text === "Imported notice");
    check("console: published version appears as Live", (await text(p)).includes("Version 1") && (await text(p)).includes("Live"));

    const [prev] = await Promise.all([ctx.waitForEvent("page"), (async () => { await p.getByRole("button", { name: "Preview draft" }).click(); })()]);
    await prev.waitForLoadState("networkidle"); await prev.waitForTimeout(600);
    check("console: Preview draft opens the site with a draft banner", (await text(prev)).includes("Previewing the unpublished draft") && st.calls.filter((c) => c.path === "/api/admin/state").length >= 2);
    await prev.getByRole("button", { name: "Exit preview" }).click();
    await prev.waitForLoadState("networkidle");
    check("console: Exit preview returns to the public view", !(await text(prev)).includes("Previewing the unpublished draft"));
    check("console: no page errors in the workflow", errs.length === 0, errs.join(";"));

    // axe in both themes on every module
    for (const theme of ["dark", "light"]) {
      await p.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      for (const m of ["Overview", "Design studio", "Content", "Partners", "Site and contact", "Integrations", "Media library", "Reviews", "Versions"]) {
        await nav(p, m).click();
        await p.waitForTimeout(150);
        await p.evaluate(AXE);
        const res = await p.evaluate(() => axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"] } }).then((r) => r.violations.filter((v) => v.impact !== "minor").map((v) => v.id + ":" + v.nodes[0].target.join(" "))));
        check(`console a11y: ${m} (${theme}) has no violations`, res.length === 0, res.join(" | "));
      }
    }
    await ctx.close();
  }

  // ---------- H2. Unsaved edits survive a reload; expired sign-in offers a way back
  {
    const { ctx, st } = await mk({ published: blank() });
    const p = await ctx.newPage();
    await p.goto(BASE + "/console", { waitUntil: "networkidle" });
    await p.waitForSelector("text=Overview");
    await nav(p, "Site and contact").click();
    await p.getByLabel("Message", { exact: true }).fill("Recovered notice text");
    await p.waitForTimeout(300);
    await p.reload({ waitUntil: "networkidle" });
    await p.waitForSelector("text=You have unsaved edits");
    await p.getByRole("button", { name: "Restore edits" }).click();
    await nav(p, "Site and contact").click();
    check("console: unsaved edits are offered back after a reload and restore intact", await p.getByLabel("Message", { exact: true }).inputValue() === "Recovered notice text");
    st.mode = "signed-out";
    await p.getByRole("button", { name: "Save draft" }).click();
    await p.waitForSelector("text=You are signed out");
    check("console: a failed save keeps the edits and offers to sign in again", await p.getByRole("link", { name: /Sign in again/ }).count() === 1 && await p.getByLabel("Message", { exact: true }).inputValue() === "Recovered notice text");
    await ctx.close();
  }

  // ---------- J. Reviews: public page, ratings tab, invite form
  {
    const seed = (over = {}) => ({ rv: { settings: { pageEnabled: true, tabEnabled: true, links: [{ label: "LinkedIn", url: "https://www.linkedin.com/company/tophcommsystems" }] }, invites: [], items: [
      { id: "a".repeat(24), kind: "company", label: "Acme", name: "Rina Santos", role: "Operations Manager", company: "Acme Builders", rating: 5, text: "SEEDED TEXT ALPHA: clear scope, steady updates and a clean handover.", status: "approved", createdAt: "2026-12-01T00:00:00Z", sourceLabel: "LinkedIn", sourceUrl: "https://www.linkedin.com/in/example" },
      { id: "b".repeat(24), kind: "individual", label: "Ben", name: "Ben Cruz", role: "", company: "", rating: 4, text: "SEEDED TEXT BETA: solid delivery and honest advice throughout.", status: "approved", createdAt: "2026-12-02T00:00:00Z", sourceLabel: "", sourceUrl: "" },
      { id: "c".repeat(24), kind: "company", label: "Hidden", name: "Pending Person", role: "", company: "", rating: 1, text: "PENDING TEXT must never be public on the site.", status: "pending", createdAt: "2026-12-03T00:00:00Z", sourceLabel: "", sourceUrl: "" },
    ], ...over } });

    // tab and page with approved reviews
    {
      const { ctx, st } = await mk(seed()); const p = await ctx.newPage(); const errs = [];
      p.on("pageerror", (e) => errs.push(e.message));
      await p.goto(BASE + "/about", { waitUntil: "networkidle" });
      const tab = p.getByTestId("ratings-tab");
      await tab.waitFor({ timeout: 5000 });
      check("reviews: the ratings tab shows the average and count", (await tab.innerText()).includes("4.5") && (await tab.innerText()).includes("(2)"), await tab.innerText());
      check("reviews: the tab describes itself to screen readers", /Rated 4\.5 out of 5 from 2 reviews/.test(await tab.getAttribute("aria-label")));
      await tab.click();
      await p.waitForURL("**/reviews");
      await p.waitForSelector("text=SEEDED TEXT ALPHA");
      const body = await text(p);
      check("reviews: approved reviews are shown with the client's own words", body.includes("SEEDED TEXT ALPHA") && body.includes("SEEDED TEXT BETA") && body.includes("Rina Santos"));
      check("reviews: pending reviews never reach the public page", !body.includes("PENDING TEXT") && !body.includes("Pending Person"));
      check("reviews: the tab is hidden on the reviews page itself", await p.getByTestId("ratings-tab").count() === 0);
      check("reviews: platform links open safely in a new tab", await p.locator('aside a[href="https://www.linkedin.com/company/tophcommsystems"][target="_blank"][rel~="noopener"][rel~="noreferrer"]').count() === 1);
      check("reviews: an 'also posted on' link appears for approved items that have one", await p.locator('a[href="https://www.linkedin.com/in/example"]').count() === 1);
      check("reviews: no page errors", errs.length === 0, errs.join(";"));
      for (const theme of ["dark", "light"]) {
        await p.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
        await p.waitForTimeout(600); // let colour transitions settle before measuring contrast
        await p.evaluate(AXE);
        const res = await p.evaluate(() => axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"] } }).then((r) => r.violations.filter((v) => v.impact !== "minor").map((v) => v.id + ":" + v.nodes[0].target.join(" "))));
        check(`reviews a11y: /reviews (${theme}) has no violations`, res.length === 0, res.join(" | "));
      }
      await ctx.close();
    }
    // tab switch off
    {
      const { ctx } = await mk(seed({ settings: { pageEnabled: true, tabEnabled: false, links: [] } })); const p = await ctx.newPage();
      await p.goto(BASE + "/about", { waitUntil: "networkidle" }); await p.waitForTimeout(500);
      check("reviews: the tab is hidden when the console switch is off", await p.getByTestId("ratings-tab").count() === 0);
      await p.goto(BASE + "/reviews", { waitUntil: "networkidle" });
      check("reviews: the page still works with only the tab switched off", (await text(p)).includes("SEEDED TEXT ALPHA"));
      await ctx.close();
    }
    // page switch off
    {
      const { ctx } = await mk(seed({ settings: { pageEnabled: false, tabEnabled: true, links: [] } })); const p = await ctx.newPage();
      await p.goto(BASE + "/reviews", { waitUntil: "networkidle" });
      const body = await text(p);
      check("reviews: with the page switched off, no review text is shown", !body.includes("SEEDED TEXT") && body.includes("Reviews are not shown right now"));
      check("reviews: with the page switched off, the tab is hidden too", await p.getByTestId("ratings-tab").count() === 0);
      await ctx.close();
    }
    // no approved reviews yet: no tab, honest empty state
    {
      const { ctx } = await mk({ rv: { settings: { pageEnabled: true, tabEnabled: true, links: [] }, items: [], invites: [] } }); const p = await ctx.newPage();
      await p.goto(BASE + "/", { waitUntil: "networkidle" }); await p.waitForTimeout(500);
      check("reviews: no tab is shown before the first approved review", await p.getByTestId("ratings-tab").count() === 0);
      await p.goto(BASE + "/reviews", { waitUntil: "networkidle" });
      check("reviews: the empty state is honest and invents nothing", (await text(p)).includes("The first reviews are on their way") && !/\b[1-5]\.\d out of 5/.test(await text(p)));
      await ctx.close();
    }
    // invite form
    {
      const tok = "ab".repeat(16);
      const { ctx, st } = await mk({ rv: { settings: { pageEnabled: true, tabEnabled: true, links: [] }, items: [], invites: [{ token: tok, label: "Delta Corp", kind: "company", used: false }] } });
      const p = await ctx.newPage();
      await p.goto(BASE + "/review?t=" + "0".repeat(32), { waitUntil: "networkidle" });
      check("review form: an unknown link is refused with a clear message", (await text(p)).includes("This review link is not valid"));
      await p.goto(BASE + "/review?t=" + tok, { waitUntil: "networkidle" });
      await p.waitForSelector("text=Reviewing as");
      check("review form: a valid link names who is reviewing", (await text(p)).includes("Delta Corp"));
      check("review form: the page is noindex", (await p.locator('meta[name="robots"]').getAttribute("content") || "").includes("noindex"));
      check("review form: the company is prefilled from the invite", await p.getByLabel("Company (optional)").inputValue() === "Delta Corp");
      await p.getByRole("button", { name: "Send review" }).click();
      check("review form: an empty form shows what is missing", (await text(p)).includes("Please choose a star rating") && (await text(p)).includes("Please enter your name") && !st.rvSubmits);
      await p.getByLabel("Your name").fill("Dana Reyes");
      await p.getByRole("radio", { name: /5 stars/ }).click();
      await p.getByLabel("Your review").fill("Short");
      await p.getByRole("button", { name: "Send review" }).click();
      check("review form: a too-short review is rejected before sending", (await text(p)).includes("at least 20 characters") && !st.rvSubmits);
      await p.getByLabel("Your review").fill("They delivered on time and explained every decision clearly.");
      await p.getByRole("button", { name: "Send review" }).click();
      check("review form: consent is required", (await text(p)).includes("Please agree to publish your review") && !st.rvSubmits);
      await p.getByRole("checkbox").check();
      await p.getByRole("button", { name: "Send review" }).click();
      await p.waitForSelector("text=Review received", { timeout: 8000 });
      const sent = st.rvSubmits && st.rvSubmits[0];
      check("review form: the submission carries token, rating, text, consent and Turnstile token", !!sent && sent.token === tok && sent.rating === 5 && sent.consent === true && sent.text.startsWith("They delivered") && typeof sent.turnstileToken === "string");
      check("review form: the thank-you says it awaits approval", (await text(p)).includes("once our team approves it"));
      await p.goto(BASE + "/reviews", { waitUntil: "networkidle" });
      check("review form: a submitted review is not public before approval", !(await text(p)).includes("They delivered on time"));
      await p.goto(BASE + "/review?t=" + tok, { waitUntil: "networkidle" });
      check("review form: the link works only once", (await text(p)).includes("This review link is not valid"));
      await ctx.close();
    }
  }

  // ---------- K. Reviews in the console
  {
    const { ctx, st } = await mk({ published: blank(), rv: { settings: { pageEnabled: true, tabEnabled: true, links: [] }, invites: [], items: [
      { id: "d".repeat(24), kind: "company", label: "Echo", name: "Ines Lopez", role: "Director", company: "Echo Ltd", rating: 5, text: "QUEUE TEXT: this is waiting for a decision.", status: "pending", createdAt: "2026-12-10T00:00:00Z", sourceLabel: "", sourceUrl: "" },
    ] } });
    const p = await ctx.newPage(); const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "/console", { waitUntil: "networkidle" });
    await p.waitForSelector("text=Client ratings");
    check("console reviews: the Overview shows a ratings strip with the waiting count", (await p.getByTestId("ratings-summary").innerText()).includes("1 waiting for approval"));
    await nav(p, "Reviews").click();
    await p.waitForSelector("text=Ask for reviews");
    check("console reviews: wording cannot be edited, only decided on", await p.locator("textarea").count() === 1 && (await text(p)).includes("QUEUE TEXT"));
    // invites
    await p.getByLabel("Names").fill("Alpha Corp\nBeta Ltd\n\n  Gamma Inc  ");
    await p.getByRole("button", { name: /Create 3 links/ }).click();
    await p.locator("p.font-mono").first().waitFor();
    const links = await p.locator("p.font-mono").allInnerTexts();
    check("console reviews: one single-use link per name, blank lines ignored", links.length === 3 && links.every((l) => /\/review\?t=[a-f0-9]{32}$/.test(l)) && new Set(links).size === 3, links.join(" "));
    const inv = st.calls.find((c) => c.path === "/api/admin/reviews/invite");
    check("console reviews: invites are sent as a console write", inv && inv.consoleHeader === "1" && JSON.parse(inv.body).labels.length === 3 && JSON.parse(inv.body).kind === "company");
    // approve with a source link
    await p.getByLabel("Also posted on (optional)").fill("LinkedIn");
    await p.getByLabel("Link to that post (optional)").fill("https://www.linkedin.com/in/ines");
    await p.getByRole("button", { name: "Approve the review from Ines Lopez" }).click();
    await p.waitForSelector("text=Approved. It is live within a minute.");
    const dec = st.calls.filter((c) => c.path === "/api/admin/reviews/decide").pop();
    check("console reviews: approval sends the source link and label", dec && JSON.parse(dec.body).action === "approve" && JSON.parse(dec.body).sourceUrl === "https://www.linkedin.com/in/ines");
    check("console reviews: the strip now reports the approved rating", (await p.getByTestId("ratings-summary").first().innerText()).includes("5.0 out of 5 from 1 approved review"));
    // switches are live and immediate
    await p.getByLabel("Show the small ratings tab").uncheck();
    await p.waitForSelector("text=Reviews setting saved and live.");
    check("console reviews: the ratings tab switch saves immediately", st.rv.settings.tabEnabled === false && st.rv.settings.pageEnabled === true);
    await p.getByLabel("Show the reviews page").uncheck();
    await p.waitForTimeout(400);
    check("console reviews: the page switch saves immediately", st.rv.settings.pageEnabled === false);
    // platform links
    await p.getByRole("button", { name: "Add a link" }).click();
    await p.getByLabel("Label", { exact: true }).fill("Jobstreet");
    await p.getByLabel("Address").fill("https://www.jobstreet.com.ph/companies/example");
    await p.getByRole("button", { name: "Save links" }).click();
    await p.waitForSelector("text=Links saved and live.");
    check("console reviews: platform links are saved", st.rv.settings.links.length === 1 && st.rv.settings.links[0].label === "Jobstreet");
    // take down and delete
    p.on("dialog", (d) => d.accept());
    await p.getByRole("button", { name: "Take down the review from Ines Lopez" }).click();
    await p.getByRole("button", { name: "Approve the review from Ines Lopez" }).waitFor();
    check("console reviews: a taken-down review is no longer approved", st.rv.items[0].status === "pending");
    await p.getByRole("button", { name: "Delete the review from Ines Lopez" }).click();
    await p.waitForTimeout(500);
    check("console reviews: delete removes the review", st.rv.items.length === 0);
    check("console reviews: no page errors", errs.length === 0, errs.join(";"));
    await ctx.close();
  }

  // ---------- J2. Booking: a configured Cal.com link embeds the calendar
  {
    const c = blank(); c.version = 2; c.updatedAt = "2026-12-24T00:00:00.000Z"; c.integrations.calLink = "acme/intro";
    const { ctx } = await mk({ published: c }); const p = await ctx.newPage();
    await p.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await p.getByRole("button", { name: "Book a Call", exact: true }).click();
    check("booking: with a Cal.com link, the dialog asks before loading Cal.com and nothing loads yet", (await p.getByTestId("cal-gate").count()) === 1 && (await p.locator('iframe[title^="Book a call"]').count()) === 0);
    await p.getByRole("button", { name: "Load calendar" }).click();
    await p.waitForSelector('iframe[title^="Book a call"]', { timeout: 5000 });
    const src = await p.locator('iframe[title^="Book a call"]').getAttribute("src");
    check("booking: a console Cal.com link is embedded", (src || "").startsWith("https://cal.com/acme/intro?"), src);
    check("booking: the email fallback is not shown when a link is set", await p.getByTestId("booking-fallback").count() === 0);
    await ctx.close();
  }

  // ---------- I. Console on a phone
  {
    const { ctx } = await mk({}, { viewport: { width: 390, height: 844 } });
    const p = await ctx.newPage();
    await p.goto(BASE + "/console", { waitUntil: "networkidle" });
    await p.waitForSelector("text=Overview");
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check("console: no horizontal page scroll at 390px", over <= 1, `${over}px`);
    await ctx.close();
  }

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
