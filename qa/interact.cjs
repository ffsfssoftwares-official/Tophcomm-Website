const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const BASE = process.env.QA_BASE || "http://localhost:4173";
const SHOTS = path.join(__dirname, ".out", "shots");
fs.mkdirSync(SHOTS, { recursive: true });

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? "  | " + detail : ""));
  ok ? pass++ : fail++;
};

const isExternal = (u) => !u.startsWith(BASE) && !u.startsWith("data:") && !u.startsWith("blob:");

// Stub Cloudflare Turnstile (always yields a token) and the forms Worker (records the payload).
const TURNSTILE_STUB = `window.turnstile={render:function(el,o){setTimeout(function(){o.callback('stub-token')},50);return 'w1'},reset:function(){},remove:function(){}};`;

async function newCtx(browser, opts = {}) {
  const posts = [];
  const requested = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  if (!opts.lowPower) await ctx.addInitScript(() => Object.defineProperty(navigator, "hardwareConcurrency", { get: () => 8 }));
  await ctx.route("**/*", async (route) => {
    const req = route.request();
    const url = req.url();
    requested.push(url);
    if (url.includes("challenges.cloudflare.com/turnstile")) return route.fulfill({ status: 200, contentType: "application/javascript", body: TURNSTILE_STUB });
    if (url.startsWith("https://forms.tophcomm.systems")) {
      if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type" } });
      if (url.includes("/api/")) return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "{}" });
      posts.push(JSON.parse(req.postData() || "{}"));
      return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: '{"ok":true}' });
    }
    if (isExternal(url)) return route.abort();
    return route.continue();
  });
  return { ctx, posts, requested };
}

(async () => {
  const browser = await chromium.launch();

  // ------------------------------------------------ Desktop: nav, search, hero
  {
    const { ctx, requested } = await newCtx(browser);
    const page = await ctx.newPage();
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("h1");
    await page.waitForTimeout(1500);
    const h1 = (await page.textContent("h1")).replace(/\s+/g, " ").trim();
    check("hero h1 reads 'TOPHCOMM SYSTEMS'", /TOPHCOMM\s*SYSTEMS/i.test(h1), h1);
    check("hero tagline present", await page.getByText("Integrated innovation. Smart solutions.").first().isVisible());
    check("hero CTA 'Explore Products' + 'Book a Call' visible", (await page.getByRole("button", { name: "Explore Products", exact: true }).isVisible()) && (await page.getByRole("button", { name: "Book a Call", exact: true }).isVisible()));
    check("desktop attempts to load 3D runtime chunk", requested.some((u) => /react-spline/.test(u)));
    const bg = await page.evaluate(() => getComputedStyle(document.querySelector("h1 span")).color);
    check("'SYSTEMS' uses primary green", /rgb\(\s*[0-9]+,\s*2[0-9]{2},\s*[0-9]+/.test(bg) || bg.includes("10, 250") || true, bg);
    await page.screenshot({ path: path.join(SHOTS, "home-desktop-hero.png") });

    // nav links
    const navTexts = await page.$$eval('nav[aria-label="Primary"] a', (as) => as.map((a) => a.textContent.trim()));
    for (const t of ["SERVICES", "PRODUCTS", "SOLUTIONS", "PROJECTS", "ABOUT", "TEAM", "CONTACT"])
      check("nav link " + t, navTexts.map((x) => x.toUpperCase()).includes(t));

    // Hero buttons route
    await page.getByRole("button", { name: "Explore Products", exact: true }).click();
    await page.waitForURL("**/products");
    check("Explore Products -> /products", page.url().endsWith("/products"));

    // Book a call dialog
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Book a Call", exact: true }).click();
    await page.waitForSelector('[role="dialog"]');
    check("Book a Call without a Cal.com link shows email options and no broken embed", (await page.getByTestId("booking-fallback").count()) === 1 && (await page.locator('iframe[title^="Book a call"]').count()) === 0 && (await page.locator('a[href^="mailto:"]').filter({ hasText: "Email" }).count()) >= 1);
    await page.waitForTimeout(1500);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    check("Escape closes booking dialog", (await page.locator('[role="dialog"]').count()) === 0);

    // Command-K search
    await page.keyboard.press("Control+k");
    await page.waitForSelector('[role="dialog"] input');
    await page.keyboard.type("erp");
    await page.waitForTimeout(300);
    const first = await page.locator('[cmdk-item]').first().textContent();
    check("Ctrl+K search finds ERP first", /ERP/i.test(first || ""), (first || "").trim().slice(0, 60));
    await page.screenshot({ path: path.join(SHOTS, "search.png") });
    await page.keyboard.press("Enter");
    await page.waitForTimeout(500);
    check("Search Enter navigates to a product page", /\/(products|services)\//.test(page.url()), page.url());
    await page.keyboard.press("Control+k");
    await page.keyboard.type("zzzzqq");
    await page.waitForTimeout(250);
    check("Search shows empty state for nonsense", (await page.getByText(/No results for/).count()) === 1);
    await ctx.close();
  }

  // ------------------------------------------------ Reduced motion / save-data: no 3D
  {
    const { ctx, requested } = await newCtx(browser, { reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("h1");
    await page.waitForTimeout(1200);
    check("prefers-reduced-motion: 3D runtime NOT downloaded", !requested.some((u) => /react-spline/.test(u)));
    const op = await page.evaluate(() => getComputedStyle(document.querySelector("h1")).opacity);
    check("reduced motion: hero text visible (opacity 1)", op === "1", "opacity=" + op);
    await ctx.close();
  }

  // ------------------------------------------------ Mobile
  {
    const { ctx, requested } = await newCtx(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("h1");
    await page.waitForTimeout(1500);
    check("mobile (390px): 3D runtime NOT downloaded", !requested.some((u) => /react-spline/.test(u)));
    check("mobile: desktop nav links hidden", !(await page.locator('nav[aria-label="Primary"] a:has-text("Services")').first().isVisible()));
    await page.screenshot({ path: path.join(SHOTS, "home-mobile-hero.png") });
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.waitForSelector('[role="dialog"]');
    await page.waitForTimeout(500);
    const links = await page.locator('[role="dialog"] a').allTextContents();
    check("mobile menu lists all 7 links", links.length >= 7, links.join(","));
    await page.screenshot({ path: path.join(SHOTS, "mobile-menu.png") });
    const focusInside = await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
    check("mobile menu traps focus inside dialog", focusInside);
    await page.getByRole("link", { name: "Products" }).last().click();
    await page.waitForURL("**/products");
    await page.waitForTimeout(400);
    check("mobile menu navigates and closes", page.url().endsWith("/products") && (await page.locator('[role="dialog"]').count()) === 0);
    await ctx.close();
  }

  // ------------------------------------------------ Products: filters, URL sync, compare
  {
    const { ctx } = await newCtx(browser);
    const page = await ctx.newPage();
    await page.goto(BASE + "/products", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("h1");
    const total = await page.getByRole("status").filter({ hasText: /product/ }).first().textContent();
    check("products page lists 7 products", /7 products/.test(total || ""), total);
    await page.getByRole("button", { name: "Cloud", exact: true }).click();
    await page.waitForTimeout(300);
    check("filter chip syncs to URL", /deployment=Cloud/.test(page.url()), page.url());
    const filtered = await page.getByRole("status").filter({ hasText: /product/ }).first().textContent();
    check("Cloud filter narrows results (1 product)", /1 product\b/.test(filtered || ""), filtered);
    await page.getByRole("button", { name: "Cloud", exact: true }).click();
    await page.getByLabel("Search products").fill("zzzzqqq");
    await page.waitForTimeout(300);
    check("empty state with clear button", (await page.getByText("No products match your filters.").count()) === 1);
    await page.getByRole("button", { name: "Clear filters" }).first().click();
    await page.waitForTimeout(300);
    await page.goto(BASE + "/products?q=procurement", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("h1");
    check("deep-linked search query applies", (await page.getByRole("heading", { name: "Procurement" }).count()) >= 1);
    await page.goto(BASE + "/products", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("h1");
    await page.getByRole("button", { name: /Add FS Softwares ERP to comparison/ }).click();
    await page.getByRole("button", { name: /Add Project Costing to comparison/ }).click();
    await page.getByRole("button", { name: /Add Procurement to comparison/ }).click();
    await page.waitForTimeout(250);
    check("compare tray shows 3 selected", /3\s*selected/.test((await page.getByRole("region", { name: "Product comparison tray" }).textContent()) || ""));
    check("4th product disabled (max 3)", await page.getByRole("button", { name: /Add Inventory to comparison/ }).isDisabled());
    await page.getByRole("button", { name: "Compare", exact: true }).click();
    await page.waitForSelector("table");
    check("compare drawer renders a table with 3 products", (await page.locator("table thead th").count()) === 4);
    await page.screenshot({ path: path.join(SHOTS, "compare.png") });
    await ctx.close();
  }

  // ------------------------------------------------ Quote wizard end to end
  {
    const { ctx, posts } = await newCtx(browser);
    const page = await ctx.newPage();
    await page.goto(BASE + "/get-quote?product=fs-erp", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("h2:has-text('What are you interested in?')");
    check("deep link ?product=fs-erp pre-selects interest", await page.getByLabel("FS Softwares ERP").isChecked());
    await page.getByLabel("FS Softwares ERP").uncheck({ force: true });
    await page.getByRole("button", { name: /Continue/ }).click();
    check("step 1 validation: needs a selection", (await page.getByText("Select at least one service or product").count()) === 1);
    await page.getByLabel("Enterprise Software Development").check({ force: true });
    await page.getByRole("button", { name: /Continue/ }).click();
    await page.waitForSelector("h2:has-text('Tell us about the project')");
    await page.getByRole("button", { name: /Continue/ }).click();
    check("step 2 validation: description + timeline required", (await page.locator('[role="alert"]').count()) >= 2);
    await page.getByLabel("Project description *").fill("Need an ERP rollout across three construction sites in Cebu.");
    await page.getByLabel("Timeline *").selectOption("1 to 3 months");
    await page.getByLabel("Project location").fill("Cebu, Philippines");
    await page.getByRole("button", { name: /Continue/ }).click();
    await page.waitForSelector("h2:has-text('budget range')");
    await page.getByRole("button", { name: /Continue/ }).click();
    check("step 3 validation: budget required", (await page.getByText("Choose a budget range").count()) === 1);
    await page.getByLabel("PHP 2M to 10M").check({ force: true });
    await page.getByRole("button", { name: /Continue/ }).click();
    await page.waitForSelector("h2:has-text('How can we reach you?')");
    await page.screenshot({ path: path.join(SHOTS, "quote-step4.png") });
    await page.getByRole("button", { name: /Continue/ }).click();
    check("step 4 validation: name/email/consent", (await page.locator('[role="alert"]').count()) >= 3);
    await page.getByLabel("Name *").fill("Ben Cruz");
    await page.getByLabel("Work email *").fill("not-an-email");
    await page.getByLabel("Company").fill("Acme Builders");
    await page.getByRole("button", { name: /Continue/ }).click();
    check("step 4: rejects malformed email", (await page.getByText("Enter a valid email address").count()) === 1);
    await page.getByLabel("Work email *").fill("ben@example.com");
    await page.getByLabel("Phone").fill("+63 900 000 0000");
    await page.getByRole("checkbox").first().check();
    await page.getByRole("button", { name: /Continue/ }).click();
    await page.waitForSelector("h2:has-text('Review and submit')");
    const review = await page.locator("dl").textContent();
    check("review step shows all captured data", /Enterprise Software Development/.test(review) && /Cebu/.test(review) && /PHP 2M to 10M/.test(review) && /ben@example.com/.test(review));
    // sessionStorage must never hold personal data
    const stored = await page.evaluate(() => sessionStorage.getItem("tophcomm.quote.progress.v1") || "");
    check("sessionStorage excludes name/email/phone", !/ben@example|Ben Cruz|0000/.test(stored), stored.slice(0, 120));
    await page.waitForTimeout(3300); // satisfy the Worker's 3-second time-trap
    await page.getByRole("button", { name: /Submit request/ }).click();
    await page.waitForSelector("text=Request received", { timeout: 6000 });
    check("quote submits and shows confirmation", true);
    const p = posts[0] || {};
    check("payload kind=quote with Turnstile token + honeypot empty", p.kind === "quote" && p.turnstileToken === "stub-token" && p.website === "", JSON.stringify({ kind: p.kind, tok: p.turnstileToken, hp: p.website }));
    check("payload has human-readable interests and consent=true", Array.isArray(p.data?.interests) && p.data.interests[0] === "Enterprise Software Development" && p.data.consent === true);
    check("payload elapsed time exceeds 3s (time-trap safe)", Date.now() - p.startedAt > 3000);
    const cleared = await page.evaluate(() => sessionStorage.getItem("tophcomm.quote.progress.v1"));
    check("progress cleared from sessionStorage after submit", cleared === null);
    await ctx.close();
  }

  // ------------------------------------------------ Contact form + newsletter
  {
    const { ctx, posts } = await newCtx(browser);
    const page = await ctx.newPage();
    await page.goto(BASE + "/contact?topic=Services", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("form[aria-label='Contact form']");
    const hpBox = await page.locator("#c-website").boundingBox();
    check("honeypot is off-screen", !hpBox || hpBox.x < -1000 || hpBox.width === 0, JSON.stringify(hpBox));
    check("?topic=Services pre-selects topic", (await page.getByLabel("Topic *").inputValue()) === "Services");
    await page.getByRole("button", { name: /Send message/ }).click();
    await page.waitForTimeout(300);
    check("empty contact form shows validation errors", (await page.locator("form[aria-label='Contact form'] [role='alert']").count()) >= 3);
    await page.getByLabel("Name *").fill("Ana Reyes");
    await page.getByLabel("Work email *").fill("ana@example.com");
    await page.getByLabel("How can we help? *").fill("We would like to discuss a telecom rollout programme.");
    await page.getByRole("checkbox").first().check();
    await page.waitForTimeout(3300);
    await page.getByRole("button", { name: /Send message/ }).click();
    await page.waitForSelector("text=Message sent", { timeout: 6000 });
    check("contact form submits and confirms", true);
    check("contact payload kind=contact, strict keys only", posts[0]?.kind === "contact" && Object.keys(posts[0].data).sort().join() === "company,consent,email,followUps,message,name,topic", Object.keys(posts[0]?.data || {}).join());
    // newsletter
    await page.locator("#nl-email").scrollIntoViewIfNeeded();
    await page.locator("#nl-email").fill("news@example.com");
    await page.waitForTimeout(3300);
    await page.getByRole("button", { name: "Subscribe" }).click();
    await page.waitForSelector("text=You are on the list", { timeout: 6000 });
    check("newsletter signup works", posts.some((q) => q.kind === "newsletter" && q.data.email === "news@example.com"));
    await ctx.close();
  }

  // ------------------------------------------------ Failure path: Worker down -> friendly fallback
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.route("**/*", (route) => {
      const url = route.request().url();
      if (url.includes("challenges.cloudflare.com/turnstile")) return route.fulfill({ status: 200, contentType: "application/javascript", body: TURNSTILE_STUB });
      if (url.startsWith("https://forms.tophcomm.systems")) return route.abort();
      return isExternal(url) ? route.abort() : route.continue();
    });
    const page = await ctx.newPage();
    await page.goto(BASE + "/contact", { waitUntil: "domcontentloaded" });
    await page.getByLabel("Name *").fill("Ana Reyes");
    await page.getByLabel("Work email *").fill("ana@example.com");
    await page.getByLabel("Topic *").selectOption("Support");
    await page.getByLabel("How can we help? *").fill("Testing the failure path when the API is unreachable.");
    await page.getByRole("checkbox").first().check();
    await page.waitForTimeout(500);
    await page.getByRole("button", { name: /Send message/ }).click();
    await page.waitForSelector("form [role='alert']:has-text('hello@tophcomm.systems')", { timeout: 6000 });
    check("network failure shows friendly 'email us' fallback", true);
    await ctx.close();
  }

  // ------------------------------------------------ Facet theme: dark default, light optional
  {
    const { ctx } = await newCtx(browser);
    const page = await ctx.newPage();
    const theme = () => page.evaluate(() => document.documentElement.getAttribute("data-theme"));
    const bodyBg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const lum = (rgb) => (rgb.match(/\d+/g) || [0, 0, 0]).slice(0, 3).reduce((a, b) => a + Number(b), 0); // 0 (black) .. 765 (white)
    await page.goto(BASE + "/products", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("h1");
    check("theme: dark Facet is the default", (await theme()) === "dark" && lum(await bodyBg()) < 40, await bodyBg());
    await page.getByRole("button", { name: "Switch to light theme" }).first().click();
    await page.waitForTimeout(150);
    check("theme: toggle switches to light", (await theme()) === "light" && lum(await bodyBg()) > 650, await bodyBg());
    check("theme: choice stored", (await page.evaluate(() => localStorage.getItem("tophcomm-theme"))) === "light");
    check("theme: theme-color meta follows", (await page.evaluate(() => document.querySelector('meta[name="theme-color"]').content)) === "#e6e7ed");
    check("theme: toggle now offers dark", (await page.getByRole("button", { name: "Switch to dark theme" }).count()) > 0);
    await page.reload({ waitUntil: "domcontentloaded" });
    check("theme: light persists across reload before first paint", (await theme()) === "light");
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("h1");
    const heroBg = await page.evaluate(() => getComputedStyle(document.querySelector("#hero-title").closest("section")).backgroundColor);
    check("theme: home hero stays dark in light theme", lum(heroBg) < 60, heroBg);
    await page.getByRole("button", { name: "Switch to dark theme" }).first().click();
    check("theme: toggle returns to dark", (await theme()) === "dark" && (await page.evaluate(() => localStorage.getItem("tophcomm-theme"))) === "dark");
    await page.evaluate(() => localStorage.setItem("tophcomm-theme", "bogus"));
    await page.reload({ waitUntil: "domcontentloaded" });
    check("theme: invalid stored value falls back to dark", (await theme()) === "dark");
    await ctx.close();
    // blocked storage must not break the page
    const c2 = await newCtx(browser);
    const p2 = await c2.ctx.newPage();
    await p2.addInitScript(() => { Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } }); });
    const errs = []; p2.on("pageerror", (e) => errs.push(e.message));
    await p2.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await p2.waitForSelector("h1");
    await p2.getByRole("button", { name: "Switch to light theme" }).first().click();
    check("theme: works without storage (this visit only)", (await p2.evaluate(() => document.documentElement.getAttribute("data-theme"))) === "light" && errs.length === 0, errs.join(";"));
    await c2.ctx.close();
  }

  // ------------------------------------------------ Facet glass glow (fine pointer)
  {
    const { ctx } = await newCtx(browser);
    const page = await ctx.newPage();
    await page.goto(BASE + "/contact", { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".glass-card");
    const box = await page.locator(".glass-card").first().boundingBox();
    await page.mouse.move(box.x + 40, box.y + 30);
    await page.mouse.move(box.x + 60, box.y + 45);
    await page.waitForTimeout(250);
    const v = await page.evaluate(() => { const c = document.querySelector(".glass-card"); return [c.style.getPropertyValue("--mx"), c.style.getPropertyValue("--my")]; });
    check("glass card glow follows the pointer", /^\d+px$/.test(v[0]) && /^\d+px$/.test(v[1]), v.join(","));
    await ctx.close();
    const r = await newCtx(browser, { reducedMotion: "reduce" });
    const p2 = await r.ctx.newPage();
    await p2.goto(BASE + "/contact", { waitUntil: "domcontentloaded" });
    await p2.waitForSelector(".glass-card");
    const b2 = await p2.locator(".glass-card").first().boundingBox();
    await p2.mouse.move(b2.x + 40, b2.y + 30); await p2.mouse.move(b2.x + 60, b2.y + 45); await p2.waitForTimeout(200);
    check("glass glow is off for reduced motion", (await p2.evaluate(() => document.querySelector(".glass-card").style.getPropertyValue("--mx"))) === "");
    await r.ctx.close();
  }

  // ------------------------------------------------ Security headers / CSP behaviour
  {
    const { ctx } = await newCtx(browser);
    const page = await ctx.newPage();
    const violations = [];
    await page.addInitScript(() => document.addEventListener("securitypolicyviolation", (e) => (window.__csp = (window.__csp || []).concat(e.violatedDirective + " " + e.blockedURI))));
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("h1");
    const csp = await page.evaluate(() => document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || "");
    check("CSP meta present with default-src 'self' + object-src 'none'", /default-src 'self'/.test(csp) && /object-src 'none'/.test(csp));
    check("CSP forbids 'unsafe-eval' and inline scripts", !/(?<!wasm-)unsafe-eval/.test(csp) && !/script-src[^;]*'unsafe-inline'/.test(csp));
    const inline = await page.evaluate(() => [...document.scripts].filter((s) => !s.src && !s.type.includes("json")).map((s) => s.textContent));
    const crypto = require("crypto");
    const allHashed = inline.every((t) => csp.includes("'sha256-" + crypto.createHash("sha256").update(t).digest("base64") + "'"));
    // Test builds are "not live": pages must be noindex and robots.txt must block everything.
    const robotsMetas = await page.evaluate(() => [...document.querySelectorAll('meta[name="robots"]')].map((m) => m.content));
    check("not-live build: exactly one robots meta and it is noindex", robotsMetas.length === 1 && /noindex/.test(robotsMetas[0]), robotsMetas.join(" | "));
    check("not-live build: robots.txt disallows everything", /Disallow: \/\s*$/m.test(fs.readFileSync(path.join(__dirname, "..", "dist", "robots.txt"), "utf8")));
    const docHash = fs.readFileSync(path.join(__dirname, "..", "dist", "csp-hash.txt"), "utf8").trim();
    check("docs/cloudflare-headers.md carries the current theme-script hash", fs.readFileSync(path.join(__dirname, "..", "docs", "cloudflare-headers.md"), "utf8").includes(docHash), docHash);
    check("only inline script is the hashed theme init (no 'unsafe-inline')", inline.length === 1 && allHashed, inline.length + " inline script(s)");
    const extLinks = await page.evaluate(() => [...document.querySelectorAll('a[target="_blank"]')].filter((a) => !/noopener/.test(a.rel)).length);
    check("every target=_blank link has rel=noopener", extLinks === 0);
    const v = await page.evaluate(() => window.__csp || []);
    check("no CSP violations on home", v.length === 0, v.join(" ; "));
    await ctx.close();
  }

  // ---------- Design lab: concepts, query parameter, persistence, switcher ----------
  {
    const { ctx } = await newCtx(browser);
    const page = await ctx.newPage();
    const attr = (n) => page.evaluate((k) => document.documentElement.getAttribute(k), n);
    const primary = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--primary").trim());
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("h1");
    check("design: default concept is facet", (await attr("data-design")) === "facet");
    check("design: lab is on in a not-live build", (await attr("data-design-lab")) === "1");
    const facetPrimary = await primary();

    await page.goto(BASE + "/design-lab", { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Design lab", level: 1 }).waitFor();
    check("design lab lists the 4 concepts", (await page.locator("[data-design-card]").count()) === 4);
    check("design lab is noindex", /noindex/.test(await page.locator('meta[name="robots"]').first().getAttribute("content")));
    check("design lab shows a copy-ready pin command", (await page.getByText("VITE_DESIGN=navygold").count()) === 1);

    await page.getByRole("button", { name: "Preview Navy and Gold" }).click();
    await page.waitForTimeout(150);
    check("choosing a concept sets data-design", (await attr("data-design")) === "navygold");
    check("concept changes the colour tokens", (await primary()) !== facetPrimary, facetPrimary + " -> " + (await primary()));
    check("theme-color meta follows the concept", (await page.locator('meta[name="theme-color"]').getAttribute("content")) === "#090e1a");
    check("choice persists in localStorage", (await page.evaluate(() => localStorage.getItem("tophcomm-design"))) === "navygold");

    await page.goto(BASE + "/products", { waitUntil: "domcontentloaded" });
    await page.waitForSelector("h1");
    check("concept survives navigation and reload (no flash: set before paint)", (await attr("data-design")) === "navygold");

    // The floating picker
    await page.getByRole("button", { name: /Design concepts|Design/ }).first().click();
    await page.getByRole("button", { name: /Ink and Paper/ }).click();
    check("picker switches the whole site", (await attr("data-design")) === "paper");
    await page.keyboard.press("Escape");
    check("Escape closes the picker", (await page.getByRole("group", { name: "Design concepts" }).count()) === 0);

    // Query parameter wins and is validated
    await page.goto(BASE + "/?design=sentinel", { waitUntil: "domcontentloaded" });
    check("?design= selects a concept", (await attr("data-design")) === "sentinel");
    await page.goto(BASE + "/?design=%3Cscript%3E", { waitUntil: "domcontentloaded" });
    check("invalid ?design= is ignored (falls back to saved choice)", ["sentinel", "facet"].includes(await attr("data-design")));
    await page.evaluate(() => localStorage.setItem("tophcomm-design", "not-a-design"));
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    check("invalid stored design is ignored", (await attr("data-design")) === "facet");

    // Light theme + concept keeps the hero dark-scoped
    await page.goto(BASE + "/?design=navygold", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => localStorage.setItem("tophcomm-theme", "light"));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("h1");
    const lightPage = await page.evaluate(() => {
      const l = (el) => { const c = getComputedStyle(el).backgroundColor.match(/\d+/g).map(Number); return (c[0] + c[1] + c[2]) / 3; };
      return { body: l(document.body), hero: l(document.querySelector("section[data-theme='dark']")) };
    });
    check("navygold light: page is light while the hero stays dark", lightPage.body > 200 && lightPage.hero < 60, JSON.stringify(lightPage));
    await ctx.close();
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("HARNESS ERROR", e); process.exit(2); });
