// Legal pages, consent, visitor privacy choices, third-party embeds, accessibility and keyboard use. The Worker is an in-test fake.
const { chromium } = require("playwright");
const fs = require("fs");
const http = require("http");
const path = require("path");
const { spawnSync } = require("child_process");
const BASE = process.env.QA_BASE || "http://localhost:4173";
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const FORMS = "https://forms.tophcomm.systems";
const ROOT = path.resolve(__dirname, "..");
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log((ok ? "PASS  " : "FAIL  ") + n + (d ? "  | " + d : "")); ok ? pass++ : fail++; };

function fake(ctx, o = {}) {
  const st = { collect: 0, spline: 0, cal: 0 };
  ctx.route("**/*", async (route) => {
    const req = route.request(), url = req.url();
    if (url.includes("prod.spline.design")) { st.spline++; return route.abort(); }
    if (url.includes("cal.com")) { st.cal++; return route.fulfill({ status: 200, contentType: "text/html", body: "<p>cal</p>" }); }
    if (url.includes("challenges.cloudflare.com")) return route.fulfill({ status: 200, contentType: "application/javascript", body: "window.turnstile={render:function(el,o){setTimeout(function(){o.callback('t')},10);return 'w'},reset:function(){},remove:function(){}};" });
    if (/^https?:\/\/(localhost|127\.0\.0\.1)/.test(url) || url.startsWith("data:") || url.startsWith("blob:")) return route.continue();
    if (!url.startsWith(FORMS)) return route.abort();
    const origin = req.headers()["origin"] || BASE;
    const cors = { "access-control-allow-origin": origin, "access-control-allow-credentials": "true", "access-control-allow-headers": "content-type, x-console", "access-control-allow-methods": "GET, POST, PUT, OPTIONS" };
    const p = new URL(url).pathname;
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const json = (status, body) => route.fulfill({ status, contentType: "application/json", headers: cors, body: JSON.stringify(body) });
    if (p === "/api/features") return json(200, { ok: true, analytics: o.analytics !== false, booking: false, chat: null });
    if (p === "/api/collect") { st.collect++; return route.fulfill({ status: 204, headers: cors }); }
    if (p === "/api/reviews") return json(200, { ok: true, pageEnabled: false, tabEnabled: false, count: 0, average: 0, distribution: [0, 0, 0, 0, 0], reviews: [], links: [] });
    return json(200, {});
  });
  return st;
}
const axeRun = async (p) => { await p.evaluate(AXE); return p.evaluate(async () => (await axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => `${v.id}:${v.nodes.length}`)); };
const wait = (p, ms = 500) => p.waitForTimeout(ms);
const GENERIC = /^(click here|here|more|read more|learn more|go|submit|link|button)$/i;

// A second copy of the site built with a Cal.com link, served from a tiny static server, to test the click-to-load gate.
async function calBuild() {
  const out = path.join(ROOT, "qa", ".out", "cal-build");
  fs.rmSync(out, { recursive: true, force: true });
  const r = spawnSync(process.execPath, [path.join(ROOT, "node_modules/vite/bin/vite.js"), "build", "--outDir", out, "--emptyOutDir"], { cwd: ROOT, env: { ...process.env, VITE_CAL_LINK: "demo/discovery" }, encoding: "utf8" });
  if (r.status !== 0) throw new Error("cal build failed: " + (r.stderr || r.stdout).slice(-400));
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2" };
  const server = http.createServer((req, res) => {
    let f = path.join(out, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (!f.startsWith(out)) { res.writeHead(403); return res.end(); }
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(out, "index.html");
    res.writeHead(200, { "Content-Type": types[path.extname(f)] || "application/octet-stream" });
    fs.createReadStream(f).pipe(res);
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => { server.close(); fs.rmSync(out, { recursive: true, force: true }); } };
}

(async () => {
  const b = await chromium.launch();
  const mk = async (o = {}, ctxOpts = {}) => { const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: "Asia/Singapore", ...ctxOpts }); const st = fake(ctx, o); return { ctx, st }; };

  // ---------- A. the legal and accessibility pages
  {
    const { ctx } = await mk(); const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    for (const [route, h1, text] of [["/refunds", /Refund policy/, /deposit/i], ["/accessibility", /Accessibility statement/, /WCAG 2\.2/], ["/privacy", /Privacy policy/, /Only the data we need/], ["/terms", /Terms of use/, /refund policy/i], ["/cookies", /Cookie notice/, /Privacy choices/]]) {
      await p.goto(BASE + route, { waitUntil: "networkidle" }); await wait(p, 400);
      check(`pages: ${route} loads with its heading and content`, (await p.locator("h1").first().innerText()).match(h1) && text.test(await p.locator("main").innerText()));
      check(`pages: ${route} shows a last-updated date of 31 December 2026`, /31 December 2026/.test(await p.locator("main").innerText()));
    }
    await p.goto(BASE + "/privacy", { waitUntil: "networkidle" });
    const heads = await p.locator("main h2").allInnerTexts();
    check("privacy: headings are numbered 1 to 12 in order", heads.every((h, i) => h.startsWith(`${i + 1}.`)) && heads.length === 12, heads.join(" | "));
    check("privacy: lists what each form asks for and what is never asked", /Contact form:/.test(await p.locator("main").innerText()) && /never ask for government ID/.test(await p.locator("main").innerText()));
    check("privacy: the follow-up section keeps its link target", (await p.locator("h2#follow-ups").count()) === 1 && (await p.locator("h2#only-needed").count()) === 1);
    await p.goto(BASE + "/", { waitUntil: "networkidle" });
    const foot = p.locator("footer");
    await foot.scrollIntoViewIfNeeded(); await p.mouse.wheel(0, 4000); await wait(p, 1200); // the newsletter form loads only when the footer comes into view
    check("footer: has Refunds, Accessibility and Privacy choices", (await foot.getByRole("link", { name: "Refunds" }).count()) === 1 && (await foot.getByRole("link", { name: "Accessibility" }).count()) === 1 && (await foot.getByRole("button", { name: "Privacy choices" }).count()) === 1);
    check("footer: the newsletter notice links to the privacy policy", (await foot.getByRole("form", { name: "Newsletter signup" }).getByRole("link", { name: "privacy policy" }).count()) === 1);
    const sm = await (await p.request.get(BASE + "/sitemap.xml")).text();
    check("sitemap: lists the refund and accessibility pages", /\/refunds</.test(sm) && /\/accessibility</.test(sm));
    check("no page errors on the legal pages", errs.length === 0, errs.join("|"));
    await ctx.close();
  }

  // ---------- B. Privacy choices dialog and analytics opt-out
  {
    const { ctx, st } = await mk(); const p = await ctx.newPage();
    await p.goto(BASE + "/", { waitUntil: "networkidle" }); await wait(p, 1800);
    check("analytics: by default a visit is counted", st.collect >= 1, `collect=${st.collect}`);
    const btn = p.locator("footer").getByRole("button", { name: "Privacy choices" });
    await btn.scrollIntoViewIfNeeded(); await btn.click(); await wait(p, 500);
    const dlg = p.getByRole("dialog", { name: "Privacy choices" });
    check("choices: the dialog opens with the analytics and 3D scene switches on", (await dlg.count()) === 1 && await dlg.getByLabel("Count my visits (our own analytics)").isChecked() && await dlg.getByLabel("Show the 3D scene on the home page").isChecked());
    check("choices: it explains the third parties (Spline, Cal.com, Turnstile)", /Spline/.test(await dlg.innerText()) && /Cal\.com/.test(await dlg.innerText()) && /Turnstile/.test(await dlg.innerText()));
    check("choices: it links to the privacy policy and cookie notice", (await dlg.getByRole("link", { name: "privacy policy" }).count()) === 1 && (await dlg.getByRole("link", { name: "cookie notice" }).count()) === 1);
    check("choices: nothing is stored while everything is on", (await p.evaluate(() => localStorage.getItem("tophcomm-prefs"))) === null);
    // focus trap
    let inside = true;
    for (let i = 0; i < 12; i++) { await p.keyboard.press("Tab"); if (!(await p.evaluate(() => !!document.activeElement?.closest("[role=dialog]")))) inside = false; }
    check("keyboard: focus stays inside the Privacy choices dialog while tabbing", inside);
    await dlg.getByLabel("Count my visits (our own analytics)").uncheck(); await wait(p, 300);
    check("choices: switching analytics off saves one small setting", /"analytics":false/.test((await p.evaluate(() => localStorage.getItem("tophcomm-prefs"))) ?? ""));
    const before = st.collect;
    await p.keyboard.press("Escape"); await wait(p, 400);
    check("keyboard: Escape closes the dialog and focus returns to the footer button", (await p.getByRole("dialog", { name: "Privacy choices" }).count()) === 0 && (await p.evaluate(() => document.activeElement?.textContent?.trim())) === "Privacy choices");
    await p.getByRole("link", { name: "Services", exact: true }).first().click(); await wait(p, 1200);
    check("analytics: after opting out, moving to another page is not counted", st.collect === before, `before=${before} after=${st.collect}`);
    await p.reload({ waitUntil: "networkidle" }); await wait(p, 1500);
    check("analytics: and a fresh visit is still not counted", st.collect === before, `before=${before} after=${st.collect}`);
    await p.locator("footer").getByRole("button", { name: "Privacy choices" }).click(); await wait(p, 400);
    check("choices: the saved choice is shown the next time", !(await p.getByLabel("Count my visits (our own analytics)").isChecked()));
    await p.getByLabel("Count my visits (our own analytics)").check(); await wait(p, 1200);
    check("analytics: switching it back on counts the current page again", st.collect > before, `before=${before} after=${st.collect}`);
    check("choices: with everything on again nothing is stored", (await p.evaluate(() => localStorage.getItem("tophcomm-prefs"))) === null);
    await ctx.close();
  }
  {
    const { ctx, st } = await mk(); const p = await ctx.newPage();
    await p.addInitScript(() => { try { Object.defineProperty(navigator, "doNotTrack", { value: "1", configurable: true }); } catch (e) {} });
    await p.goto(BASE + "/", { waitUntil: "networkidle" }); await wait(p, 1500);
    await p.locator("footer").getByRole("button", { name: "Privacy choices" }).click(); await wait(p, 400);
    const cb = p.getByLabel("Count my visits (our own analytics)");
    check("analytics: with Do Not Track the visit is never counted and the switch shows off and locked", st.collect === 0 && !(await cb.isChecked()) && await cb.isDisabled() && /Do Not Track|Global Privacy/.test(await p.getByRole("dialog").innerText()));
    await ctx.close();
  }

  // ---------- C. the 3D scene (third party)
  {
    const { ctx, st } = await mk(); const p = await ctx.newPage();
    await p.addInitScript(() => { try { localStorage.setItem("tophcomm-prefs", JSON.stringify({ analytics: true, scene: false })); } catch (e) {} });
    await p.goto(BASE + "/", { waitUntil: "networkidle" }); await wait(p, 2500);
    check("scene: with it switched off Spline is never contacted and the still picture is used", st.spline === 0 && (await p.locator('img[src*="hero-poster"]').count()) >= 1, `spline=${st.spline}`);
    await ctx.close();
  }
  {
    const { ctx, st } = await mk(); const p = await ctx.newPage();
    // a headless container can report 1 or 2 cores, which the site treats as a low-power device and then skips the 3D scene
    await p.addInitScript(() => { Object.defineProperty(navigator, "hardwareConcurrency", { value: 8 }); Object.defineProperty(navigator, "deviceMemory", { value: 8 }); });
    await p.goto(BASE + "/", { waitUntil: "networkidle" }); await wait(p, 3000);
    check("scene: by default the scene is requested from Spline (so the switch above is a real difference)", st.spline >= 1, `spline=${st.spline}`);
    await p.locator("footer").getByRole("button", { name: "Privacy choices" }).click(); await wait(p, 300);
    await p.getByLabel("Show the 3D scene on the home page").uncheck(); await wait(p, 300);
    check("scene: switching it off stores the choice", /"scene":false/.test((await p.evaluate(() => localStorage.getItem("tophcomm-prefs"))) ?? ""));
    await ctx.close();
  }

  // ---------- D. Cal.com click-to-load gate (a second build with a Cal link)
  let cal = null;
  try { cal = await calBuild(); } catch (e) { check("cal build for the gate test", false, String(e.message)); }
  if (cal) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: "Asia/Singapore" }); const st = fake(ctx);
    const p = await ctx.newPage();
    await p.goto(cal.url + "/", { waitUntil: "networkidle" }); await wait(p, 1200);
    await p.getByRole("button", { name: /book a call/i }).first().click(); await wait(p, 900);
    const dlg = p.getByRole("dialog");
    check("cal gate: opening Book a call shows the notice and does not contact Cal.com", (await p.getByTestId("cal-gate").count()) === 1 && st.cal === 0 && /Cal\.com, a third party/.test(await dlg.innerText()), `cal=${st.cal}`);
    check("cal gate: there is a way to book without Cal.com (send a message)", (await dlg.getByRole("link", { name: "Send a message instead" }).count()) === 1);
    check("cal gate: the dialog has no accessibility violations", (await axeRun(p)).length === 0);
    await p.getByRole("button", { name: "Load calendar" }).click(); await wait(p, 900);
    check("cal gate: only after pressing Load calendar does the frame load from Cal.com", (await p.locator("iframe[title^='Book a call']").count()) === 1 && st.cal >= 1, `cal=${st.cal}`);
    await p.keyboard.press("Escape"); await wait(p, 400);
    await p.getByRole("button", { name: /book a call/i }).first().click(); await wait(p, 700);
    check("cal gate: closing and reopening asks again", (await p.getByTestId("cal-gate").count()) === 1 && (await p.locator("iframe[title^='Book a call']").count()) === 0);
    await ctx.close(); cal.close();
  }

  // ---------- E. keyboard navigation, alt text, button labels
  {
    const { ctx } = await mk(); const p = await ctx.newPage();
    for (const route of ["/", "/services", "/contact", "/refunds"]) {
      await p.goto(BASE + route, { waitUntil: "networkidle" }); await wait(p, 600);
      await p.keyboard.press("Tab");
      check(`keyboard: ${route} - the first Tab stop is the skip link`, (await p.evaluate(() => document.activeElement?.textContent?.trim())) === "Skip to main content");
      await p.keyboard.press("Enter"); await wait(p, 200);
      check(`keyboard: ${route} - the skip link moves focus to the main content`, (await p.evaluate(() => document.activeElement?.id)) === "main");
      // walk the page: every stop must show a visible focus indicator and have an accessible name
      await p.goto(BASE + route, { waitUntil: "networkidle" }); await wait(p, 500);
      let bad = []; let seen = new Set(); let reachedFooter = false;
      for (let i = 0; i < 90; i++) {
        await p.keyboard.press("Tab");
        const info = await p.evaluate(() => {
          const el = document.activeElement; if (!el || el === document.body) return null;
          const cs = getComputedStyle(el);
          const outline = cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0;
          const ring = cs.boxShadow && cs.boxShadow !== "none";
          const name = (el.getAttribute("aria-label") || el.innerText || (el.labels && el.labels[0] && el.labels[0].textContent) || el.getAttribute("title") || el.getAttribute("placeholder") || (el.id && document.querySelector(`label[for="${el.id}"]`)?.textContent) || el.querySelector("img")?.getAttribute("alt") || "").trim();
          return { tag: el.tagName, name: name.slice(0, 40), visible: outline || !!ring || el.classList.contains("skip-link"), inFooter: !!el.closest("footer"), key: el.tagName + name };
        });
        if (!info) continue;
        if (seen.has(info.key + i)) break; seen.add(info.key + i);
        if (!info.visible) bad.push("no-focus-ring:" + info.tag + ":" + info.name);
        if (!info.name && info.tag !== "IFRAME") bad.push("no-name:" + info.tag);
        if (GENERIC.test(info.name)) bad.push("generic:" + info.name);
        if (info.inFooter) reachedFooter = true;
      }
      check(`keyboard: ${route} - every Tab stop shows focus and has a clear name, and the footer is reachable`, bad.length === 0 && reachedFooter, bad.slice(0, 4).join(" ; "));
    }
    await ctx.close();
  }
  {
    const { ctx } = await mk(); const p = await ctx.newPage();
    const routes = ["/", "/services", "/products", "/solutions", "/about", "/team", "/contact", "/get-quote", "/insights", "/reviews", "/security", "/refunds", "/accessibility"];
    let badAlt = [], missing = [], generic = [], unnamed = [];
    for (const route of routes) {
      await p.goto(BASE + route, { waitUntil: "networkidle" }); await wait(p, 500);
      const r = await p.evaluate((G) => {
        const rx = new RegExp(G, "i");
        const out = { missing: [], badAlt: [], generic: [], unnamed: [] };
        document.querySelectorAll("img").forEach((i) => {
          const a = i.getAttribute("alt");
          if (a === null) out.missing.push(i.getAttribute("src"));
          else if (/\.(png|jpe?g|webp|svg|gif)$/i.test(a) || /^(image|photo|picture|img|logo)$/i.test(a.trim())) out.badAlt.push(a);
        });
        document.querySelectorAll("button, a[href], [role=button]").forEach((el) => {
          const name = (el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") && document.getElementById(el.getAttribute("aria-labelledby"))?.textContent || el.textContent || el.getAttribute("title") || el.querySelector("img")?.getAttribute("alt") || "").trim();
          if (!name) out.unnamed.push(el.outerHTML.slice(0, 80));
          else if (rx.test(name)) out.generic.push(name);
        });
        return out;
      }, GENERIC.source);
      missing.push(...r.missing.map((x) => route + " " + x)); badAlt.push(...r.badAlt.map((x) => route + " " + x)); generic.push(...r.generic.map((x) => route + " " + x)); unnamed.push(...r.unnamed.map((x) => route + " " + x));
    }
    check(`alt text: every image on ${routes.length} pages has an alt attribute`, missing.length === 0, missing.slice(0, 3).join(" ; "));
    check("alt text: no alt is a file name or a bare word like image or photo", badAlt.length === 0, badAlt.slice(0, 3).join(" ; "));
    check("buttons and links: none is unnamed", unnamed.length === 0, unnamed.slice(0, 3).join(" ; "));
    check("buttons and links: none is only a vague label such as click here or learn more", generic.length === 0, generic.slice(0, 5).join(" ; "));
    await ctx.close();
  }

  // ---------- F. contrast and phone width on the new pages and the dialog
  for (const scheme of ["dark", "light"]) {
    const { ctx } = await mk({}, { colorScheme: scheme }); const p = await ctx.newPage();
    await p.addInitScript((t) => { try { localStorage.setItem("tophcomm-theme", t); } catch (e) {} }, scheme);
    for (const route of ["/refunds", "/accessibility", "/privacy", "/terms", "/cookies"]) {
      await p.goto(BASE + route, { waitUntil: "networkidle" }); await wait(p, 700);
      const v = await axeRun(p);
      check(`contrast and a11y: ${route} has no violations (${scheme})`, v.length === 0, v.join(","));
    }
    await p.goto(BASE + "/", { waitUntil: "networkidle" }); await wait(p, 800);
    await p.locator("footer").getByRole("button", { name: "Privacy choices" }).click(); await wait(p, 900);
    const v = await axeRun(p);
    check(`contrast and a11y: the Privacy choices dialog has no violations (${scheme})`, v.length === 0, v.join(","));
    await ctx.close();
  }
  {
    const { ctx } = await mk({}, { viewport: { width: 360, height: 740 } }); const p = await ctx.newPage();
    for (const route of ["/refunds", "/accessibility", "/privacy"]) {
      await p.goto(BASE + route, { waitUntil: "networkidle" }); await wait(p, 500);
      check(`phone: ${route} has no sideways scroll at 360 px`, !(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)));
    }
    await p.goto(BASE + "/", { waitUntil: "networkidle" }); await wait(p, 500);
    await p.locator("footer").getByRole("button", { name: "Privacy choices" }).click(); await wait(p, 700);
    const box = await p.getByRole("dialog").boundingBox();
    check("phone: the Privacy choices dialog fits a 360 px screen", box && box.x >= 0 && box.x + box.width <= 361 && box.y >= 0 && box.y + box.height <= 741, JSON.stringify(box));
    await ctx.close();
  }

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
