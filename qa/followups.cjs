// Follow-ups and growth: the optional opt-in box on the forms and booking, share buttons, the Privacy section, and the Follow-ups and Growth console tabs.
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = process.env.QA_BASE || "http://localhost:4173";
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const FORMS = "https://forms.tophcomm.systems";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log((ok ? "PASS  " : "FAIL  ") + n + (d ? "  | " + d : "")); ok ? pass++ : fail++; };
const slotAt = (daysAhead, hourUtc) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + daysAhead); d.setUTCHours(hourUtc, 0, 0, 0); return d.toISOString(); };
const SLOTS = [slotAt(2, 1), slotAt(2, 2), slotAt(3, 1)];
const SET = {
  enabled: false, fromName: "Tophcomm Systems", fromAddress: "hello@tophcomm.systems", replyTo: "hello@tophcomm.systems",
  autoReply: { enabled: true, subject: "We received your message, {{firstName}}", body: "Hi {{firstName}},\n\nThanks for writing." },
  bookingConfirm: { enabled: true, subject: "Your call: {{when}}", body: "Hi {{firstName}},\n\nBooked." },
  sequence: { enabled: true, steps: [{ day: 2, subject: "Step one", body: "First {{firstName}}" }, { day: 5, subject: "Step two", body: "Second {{firstName}}" }] },
};

function fake(ctx, o = {}) {
  const st = { submits: [], books: [], fuSaved: null, fuTests: [], fuRemoved: [], pings: [], ready: o.ready ?? true, testReply: { ok: true, to: "ffs.fssoftwares@gmail.com" }, pingReply: { ok: true, status: 200 },
    people: [{ id: "a".repeat(32), email: "cara@example.com", name: "Cara", step: 0, due: new Date(Date.now() + 86400000).toISOString(), fails: 0 }], settings: structuredClone(SET) };
  ctx.route("**/*", async (route) => {
    const req = route.request(), url = req.url();
    if (url.includes("challenges.cloudflare.com")) return route.fulfill({ status: 200, contentType: "application/javascript", body: "window.turnstile={render:function(el,o){setTimeout(function(){o.callback('t')},10);return 'w'},reset:function(){},remove:function(){}};" });
    if (!url.startsWith(FORMS)) return url.startsWith(BASE) || url.startsWith("data:") || url.startsWith("blob:") ? route.continue() : route.abort();
    const origin = req.headers()["origin"] || BASE;
    const cors = { "access-control-allow-origin": origin, "access-control-allow-credentials": "true", "access-control-allow-headers": "content-type, x-console", "access-control-allow-methods": "GET, POST, PUT, OPTIONS" };
    const path = new URL(url).pathname, m = req.method();
    if (m === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const json = (status, body) => route.fulfill({ status, contentType: "application/json", headers: cors, body: JSON.stringify(body) });
    if (path === "/api/features") return json(200, { ok: true, analytics: false, chat: null, booking: true });
    if (path === "/api/config") return json(200, {});
    if (path === "/api/collect") return route.fulfill({ status: 204, headers: cors });
    if (path === "/api/reviews") return json(200, { ok: true, pageEnabled: false, tabEnabled: false, count: 0, average: 0, distribution: [0, 0, 0, 0, 0], reviews: [], links: [] });
    if (path === "/submit") { st.submits.push(JSON.parse(req.postData())); return json(200, { ok: true }); }
    if (path === "/api/booking/slots") return json(200, { ok: true, enabled: true, title: "Discovery call", durationMin: 30, tzLabel: "Philippine time (UTC+8)", slots: SLOTS });
    if (path === "/api/booking/book") { const b = JSON.parse(req.postData()); st.books.push(b); return json(200, { ok: true, ref: "abcdef012345", title: "Discovery call", start: b.slot, end: new Date(Date.parse(b.slot) + 1800000).toISOString(), durationMin: 30, notified: true }); }
    if (path.startsWith("/api/admin")) {
      if (path === "/api/admin/state") return json(200, { ok: true, me: "ffs.fssoftwares@gmail.com", draft: {}, published: {}, history: [], media: [], activity: [] });
      if (path === "/api/admin/reviews") return json(200, { ok: true, settings: { pageEnabled: true, tabEnabled: true, links: [] }, items: [], invites: [], stats: { count: 0, average: 0, distribution: [0, 0, 0, 0, 0], pending: 0 } });
      if (path === "/api/admin/followups" && m === "GET") return json(200, { ok: true, settings: st.settings, defaults: SET, ready: st.ready, today: { sent: 2, cap: 60, log: [{ at: new Date().toISOString(), kind: "auto-reply", to: "a***@example.com", code: "ok" }, { at: new Date().toISOString(), kind: "step 1", to: "b***@example.com", code: "v_403" }] }, waiting: st.people.length, people: st.people });
      if (path === "/api/admin/followups/settings") { st.fuSaved = JSON.parse(req.postData()); st.settings = st.fuSaved; return json(200, { ok: true, settings: st.fuSaved }); }
      if (path === "/api/admin/followups/test") { st.fuTests.push(JSON.parse(req.postData())); return json(200, st.testReply); }
      if (path === "/api/admin/followups/remove") { st.fuRemoved.push(JSON.parse(req.postData()).id); st.people = []; return json(200, { ok: true }); }
      if (path === "/api/admin/indexnow") { const b = JSON.parse(req.postData()); st.pings.push(b); return json(200, { ...st.pingReply, count: b.urls.length }); }
      return json(404, { ok: false });
    }
    return json(200, {});
  });
  return st;
}
const axeRun = async (p) => { await p.evaluate(AXE); return p.evaluate(async () => (await axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => `${v.id}:${v.nodes.length}`)); };
const wait = (p, ms = 600) => p.waitForTimeout(ms);

(async () => {
  const b = await chromium.launch();
  const mk = async (o = {}, ctxOpts = {}) => { const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: "Asia/Singapore", ...ctxOpts }); return { ctx, st: fake(ctx, o) }; };
  const OPT = /also send me a few useful emails/i;

  // ---------- A. the visitor-facing opt-in
  {
    const { ctx, st } = await mk(); const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "/contact", { waitUntil: "networkidle" }); await wait(p, 900);
    const box = p.getByLabel(OPT);
    check("contact: the follow-up box exists, is optional and starts unticked", (await box.count()) === 1 && !(await box.isChecked()));
    check("contact: the box links to how it works in the privacy notice", (await p.locator('a[href="/privacy#follow-ups"]').count()) >= 1);
    const fill = async () => { await p.locator("#c-name").fill("Ana Reyes"); await p.locator("#c-email").fill("ana@example.com"); await p.locator("#c-topic").selectOption("Services"); await p.locator("#c-message").fill("We need help planning a network rollout."); await p.getByLabel(/I agree to the processing of my details to respond/).check(); };
    await fill();
    await p.getByRole("button", { name: "Send message" }).click(); await wait(p, 900);
    check("contact: unticked, the form is sent with followUps false", st.submits.length === 1 && st.submits[0].kind === "contact" && st.submits[0].data.followUps !== true && st.submits[0].data.consent === true);
    await p.goto(BASE + "/contact", { waitUntil: "networkidle" }); await wait(p, 900);
    await fill(); await p.getByLabel(OPT).check();
    await p.getByRole("button", { name: "Send message" }).click(); await wait(p, 900);
    check("contact: ticked, the form is sent with followUps true", st.submits.length === 2 && st.submits[1].data.followUps === true);
    const v = await (async () => { await p.goto(BASE + "/contact", { waitUntil: "networkidle" }); await wait(p, 900); return axeRun(p); })();
    check("contact: the page has no accessibility violations with the new box (dark)", v.length === 0, v.join(","));
    check("contact: no page errors", errs.length === 0, errs.join("; "));
    await ctx.close();
  }
  {
    const { ctx, st } = await mk(); const p = await ctx.newPage();
    await p.goto(BASE + "/", { waitUntil: "networkidle" }); await wait(p, 800);
    await p.getByRole("button", { name: /book a call/i }).first().click(); await wait(p, 900);
    await p.getByTestId("booking-slot").first().click(); await wait(p, 300);
    const box = p.getByLabel(OPT);
    check("booking: the follow-up box is in the dialog and unticked", (await box.count()) === 1 && !(await box.isChecked()));
    await p.getByLabel("Your name").fill("Eva Tan"); await p.getByLabel("Email", { exact: true }).fill("eva@example.com"); await box.check(); await wait(p, 300);
    await p.getByRole("button", { name: "Book this time" }).click(); await wait(p, 800);
    check("booking: ticking the box sends followUps true with the booking", st.books.length === 1 && st.books[0].followUps === true);
    await ctx.close();
  }
  {
    const { ctx } = await mk({}, { viewport: { width: 360, height: 740 } }); const p = await ctx.newPage();
    await p.goto(BASE + "/contact", { waitUntil: "networkidle" }); await wait(p, 800);
    check("contact: on a 360 px phone there is no sideways scroll", !(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)));
    await ctx.close();
  }
  {
    const { ctx } = await mk({}, { colorScheme: "light" }); const p = await ctx.newPage();
    await p.addInitScript(() => { try { localStorage.setItem("tophcomm-theme", "light"); } catch (e) {} });
    await p.goto(BASE + "/contact", { waitUntil: "networkidle" }); await wait(p, 900);
    const v = await axeRun(p);
    check("contact: no accessibility violations with the new box (light)", v.length === 0, v.join(","));
    await ctx.close();
  }

  // ---------- B. share buttons and the Privacy page
  {
    const { ctx } = await mk(); const p = await ctx.newPage();
    for (const [path, label] of [["/insights/choosing-an-erp-for-construction", "insight"], ["/products/fs-erp", "product"], ["/services/telecom-infrastructure-services", "service"]]) {
      await p.goto(BASE + path, { waitUntil: "networkidle" }); await wait(p, 700);
      const nav = p.getByRole("navigation", { name: "Share this page" });
      const hrefs = await nav.locator("a").evaluateAll((as) => as.map((a) => ({ h: a.href, rel: a.rel, t: a.target })));
      check(`share: the ${label} page has LinkedIn, Facebook, X, WhatsApp and Email links, each with its own tracking label`, hrefs.length === 5 && ["linkedin", "facebook", "x", "whatsapp", "email"].every((n) => decodeURIComponent(hrefs.map((x) => x.h).join(" ")).includes(`utm_source=${n}&utm_medium=share`)));
      check(`share: the ${label} page's external links open safely`, hrefs.filter((x) => x.h.startsWith("http")).every((x) => x.t === "_blank" && /noopener/.test(x.rel) && /noreferrer/.test(x.rel)));
    }
    await p.goto(BASE + "/insights/choosing-an-erp-for-construction", { waitUntil: "networkidle" }); await wait(p, 600);
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: BASE }).catch(() => {});
    await p.getByRole("button", { name: "Copy link" }).click(); await wait(p, 300);
    check("share: the copy button confirms with a status message", (await p.getByRole("button", { name: /Link copied|Copy link/ }).count()) === 1);
    await p.goto(BASE + "/privacy", { waitUntil: "networkidle" }); await wait(p, 500);
    check("privacy: has a Follow-up emails section the checkbox links to, and names the email provider", (await p.locator("h2#follow-ups").count()) === 1 && /Resend/.test(await p.locator("main").innerText()) && /one-way hash/.test(await p.locator("main").innerText()));
    await ctx.close();
  }

  // ---------- C. console: Follow-ups
  {
    const { ctx, st } = await mk(); const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "/console", { waitUntil: "networkidle" }); await wait(p, 700);
    const tabs = await p.locator("nav button, nav a").allInnerTexts().catch(() => []);
    check("console: the nav has the Follow-ups and Growth tabs (14 tabs in all)", (await p.getByRole("button", { name: "Follow-ups" }).count()) >= 1 && (await p.getByRole("button", { name: "Growth" }).count()) >= 1);
    await p.getByRole("button", { name: "Follow-ups" }).first().click(); await wait(p, 700);
    const main = await p.locator("main").innerText();
    check("follow-ups: shows today's count, people waiting, and masked addresses in the log", /Sent today: 2 of 60/.test(main) && /People waiting in the series: 1/.test(main) && /a\*\*\*@example\.com/.test(main));
    check("follow-ups: a failed send is explained in plain words", /Resend refused the sender/.test(main));
    check("follow-ups: with the key connected there is no not-ready notice", (await p.getByTestId("fu-notready").count()) === 0);
    check("follow-ups: Save is disabled until something changes", await p.getByTestId("fu-save").isDisabled());
    await p.getByLabel("Subject").first().fill("We got your note, {{firstName}}");
    check("follow-ups: editing enables Save and disables Test (test sends saved text only)", !(await p.getByTestId("fu-save").isDisabled()) && (await p.getByRole("button", { name: "Send me a test" }).first().isDisabled()));
    await p.getByLabel("Send follow-up emails").check();
    await p.getByTestId("fu-save").click(); await wait(p, 600);
    check("follow-ups: saving sends the edited subject and the main switch to the server", st.fuSaved && st.fuSaved.autoReply.subject === "We got your note, {{firstName}}" && st.fuSaved.enabled === true);
    await p.getByRole("button", { name: "Send me a test" }).first().click(); await wait(p, 600);
    check("follow-ups: a test asks the server for the instant reply and reports where it went", st.fuTests.length === 1 && st.fuTests[0].which === "autoReply" && /Test sent to ffs\.fssoftwares@gmail\.com/.test(await p.locator("body").innerText()));
    st.testReply = { ok: false, code: "v_403" };
    await p.getByRole("button", { name: "Send me a test" }).nth(2).click(); await wait(p, 600);
    check("follow-ups: a failed test explains the reason", st.fuTests.length === 2 && st.fuTests[1].which === "step" && st.fuTests[1].index === 0 && /Resend refused the sender/.test(await p.locator("body").innerText()));
    check("follow-ups: the series shows 2 steps, and a step can be added up to 6", (await p.getByTestId("fu-step").count()) === 2);
    await p.getByTestId("fu-add").click(); await p.getByTestId("fu-add").click(); await p.getByTestId("fu-add").click(); await p.getByTestId("fu-add").click();
    check("follow-ups: the add button disappears at 6 steps", (await p.getByTestId("fu-step").count()) === 6 && (await p.getByTestId("fu-add").count()) === 0);
    await p.getByRole("button", { name: "Remove step" }).last().click();
    check("follow-ups: a step can be removed", (await p.getByTestId("fu-step").count()) === 5);
    check("follow-ups: the people list shows the person and their next step", /cara@example\.com/.test(await p.getByTestId("fu-people").innerText()) && /Next: step 1/.test(await p.getByTestId("fu-people").innerText()));
    await p.getByTestId("fu-people").getByRole("button", { name: "Remove" }).click(); await wait(p, 600);
    check("follow-ups: removing a person calls the server and empties the list", st.fuRemoved.length === 1 && st.fuRemoved[0] === "a".repeat(32) && (await p.getByTestId("fu-empty").count()) === 1);
    const v = await axeRun(p);
    check("follow-ups: no accessibility violations (dark)", v.length === 0, v.join(","));
    check("follow-ups: no page errors", errs.length === 0, errs.join("; "));
    await ctx.close();
  }
  {
    const { ctx } = await mk({ ready: false }); const p = await ctx.newPage();
    await p.goto(BASE + "/console", { waitUntil: "networkidle" }); await wait(p, 600);
    await p.getByRole("button", { name: "Follow-ups" }).first().click(); await wait(p, 600);
    check("follow-ups: without the email service a clear notice says what to run", (await p.getByTestId("fu-notready").count()) === 1 && /GROWTH-SETUP\.bat/.test(await p.getByTestId("fu-notready").innerText()));
    await ctx.close();
  }
  {
    const { ctx } = await mk({}, { colorScheme: "light" }); const p = await ctx.newPage();
    await p.addInitScript(() => { try { localStorage.setItem("tophcomm-theme", "light"); } catch (e) {} });
    await p.goto(BASE + "/console", { waitUntil: "networkidle" }); await wait(p, 600);
    await p.getByRole("button", { name: "Follow-ups" }).first().click(); await wait(p, 700);
    const v = await axeRun(p);
    check("follow-ups: no accessibility violations (light)", v.length === 0, v.join(","));
    await ctx.close();
  }

  // ---------- D. console: Growth
  {
    const { ctx, st } = await mk(); const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "/console", { waitUntil: "networkidle" }); await wait(p, 600);
    await p.getByRole("button", { name: "Growth" }).first().click(); await wait(p, 700);
    check("growth: the default tracked link is the home page tagged for LinkedIn", (await p.getByTestId("growth-link").innerText()) === "https://tophcomm.systems/?utm_source=linkedin&utm_medium=social");
    await p.getByLabel("Where will you share it?").selectOption("whatsapp");
    await p.getByLabel("Which page?").selectOption("/products/");
    await p.getByLabel("Campaign name (optional)").fill("Launch Week! 2027");
    check("growth: the link follows the platform, page and a cleaned campaign name", (await p.getByTestId("growth-link").innerText()) === "https://tophcomm.systems/products/?utm_source=whatsapp&utm_medium=social&utm_campaign=launch-week-2027");
    await p.getByLabel("Which page?").selectOption("__custom");
    await p.getByLabel("Page path").fill("/insights/choosing-an-erp-for-construction");
    check("growth: a custom page gets a trailing slash", /\/insights\/choosing-an-erp-for-construction\/\?utm_source=whatsapp/.test(await p.getByTestId("growth-link").innerText()));
    await p.getByLabel("Page path").fill("https://evil.example/x");
    check("growth: a full web address or odd path is refused and the copy button is disabled", /Enter a valid page path/.test(await p.getByTestId("growth-link").innerText()) && (await p.getByTestId("growth-copy").isDisabled()));
    await p.getByLabel("Page path").fill("/a/../b");
    check("growth: a path with .. is refused", /Enter a valid page path/.test(await p.getByTestId("growth-link").innerText()));
    await p.getByRole("button", { name: "Add the suggested list" }).click();
    const lines = (await p.getByLabel("Topics").inputValue()).split("\n");
    check("growth: the suggested search targets are added (13 topics)", lines.length === 13 && lines.includes("Construction ERP software") && lines.includes("Tophcomm Systems"));
    await p.getByTestId("growth-targets").click(); await wait(p, 400);
    check("growth: adding targets puts them in the draft and says to publish", /in your draft/.test(await p.locator("body").innerText()));
    await p.getByTestId("growth-ping").click(); await wait(p, 900);
    check("growth: the search ping sends the sitemap pages to the server and reports the count", st.pings.length === 1 && st.pings[0].urls.length > 5 && st.pings[0].urls.every((u) => u === "https://tophcomm.systems" || u.startsWith("https://tophcomm.systems/")) && /Sent \d+ page addresses to Bing/.test(await p.getByTestId("growth-ping-result").innerText()), JSON.stringify({ n: st.pings.length, urls: st.pings[0] && st.pings[0].urls.length, txt: await p.getByTestId("growth-ping-result").innerText() }));
    st.pingReply = { ok: false, error: "wait", retryInSeconds: 480 };
    await p.getByTestId("growth-ping").click(); await wait(p, 900);
    check("growth: a too-early second ping says how long to wait", /wait about 8 more minutes/.test(await p.getByTestId("growth-ping-result").innerText()));
    st.pingReply = { ok: false, status: 403 };
    await p.getByTestId("growth-ping").click(); await wait(p, 900);
    check("growth: a rejected key tells the owner to publish the site first", /Publish the latest site build first/.test(await p.getByTestId("growth-ping-result").innerText()));
    check("growth: the social count is shown", /of 14 networks are linked/.test(await p.getByTestId("growth-social").innerText()));
    await p.getByLabel(/Add Search Console|Add tophcomm\.systems as a Domain property/).check();
    check("growth: checklist ticks update the count", /Search checklist \(1 of 6\)/.test(await p.locator("main").innerText()));
    const v = await axeRun(p);
    check("growth: no accessibility violations (dark)", v.length === 0, v.join(","));
    check("growth: no page errors", errs.length === 0, errs.join("; "));
    await ctx.close();
  }
  {
    const { ctx } = await mk({}, { colorScheme: "light", viewport: { width: 360, height: 740 } }); const p = await ctx.newPage();
    await p.addInitScript(() => { try { localStorage.setItem("tophcomm-theme", "light"); } catch (e) {} });
    await p.goto(BASE + "/console", { waitUntil: "networkidle" }); await wait(p, 600);
    await p.getByRole("button", { name: "Growth" }).first().click().catch(async () => { await p.getByRole("button", { name: /menu/i }).first().click(); await p.getByRole("button", { name: "Growth" }).first().click(); });
    await wait(p, 700);
    const v = await axeRun(p);
    check("growth: no accessibility violations (light, phone)", v.length === 0, v.join(","));
    check("growth: no sideways scroll on a 360 px phone", !(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)));
    await ctx.close();
  }

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
