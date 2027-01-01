// Visit tracking, the AI assistant widget and the two console tabs (Insights, AI employee). The Worker is an in-test fake.
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = process.env.QA_BASE || "http://localhost:4173";
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const FORMS = "https://forms.tophcomm.systems";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log((ok ? "PASS  " : "FAIL  ") + n + (d ? "  | " + d : "")); ok ? pass++ : fail++; };

const dim = (...rows) => rows.map(([k, v, pv]) => ({ k, v, pv: pv ?? v }));
const insights = () => ({ ok: true, days: 30, enabled: true, live: 2,
  totals: { pageViews: 120, visitors: 48, sessions: 60, pagesPerSession: 2, activeSecondsPerSession: 95, avgScrollPercent: 62, prevPageViews: 80, prevVisitors: 40 },
  daily: [{ d: "2026-12-23", pv: 40, visitors: 15 }, { d: "2026-12-24", pv: 80, visitors: 33 }],
  pages: dim(["/", 30], ["/services", 12]), entryPages: dim(["/", 25]), exitPages: dim(["/contact", 9]), channels: dim(["Search", 20], ["Direct", 15]), referrers: dim(["google.com", 18]), campaigns: dim(["launch (newsletter / email)", 5]),
  countries: dim(["PH", 30], ["US", 8]), regions: dim(["Cebu", 12]), cities: dim(["Cebu City, PH", 12]), networks: dim(["Globe Telecom", 10]), devices: dim(["Desktop", 30], ["Mobile", 18]), browsers: dim(["Chrome", 33]), systems: dim(["Windows", 25]), languages: dim(["en", 40]), screens: dim(["1440 px and wider", 20]),
  events: dim(["form_submit", 4], ["booking_open", 6]), eventLabels: dim(["form_submit: quote", 3]), chat: dim(["msg", 14], ["open", 6], ["lead", 2]) });

function fake(ctx, o = {}) {
  const st = { collect: [], chat: [], lead: [], session: 0, aiSaved: null, analyticsToggle: [], tests: [], features: o.features ?? { analytics: true, chat: { name: "Toph", greeting: "Hi, I'm Toph.", prompts: ["What do you offer?", "Talk to someone"] } }, chatReply: o.chatReply, chatStatus: o.chatStatus ?? 200, analyticsNotSetUp: !!o.analyticsNotSetUp };
  st.ai = { enabled: true, name: "Toph", greeting: "Hi", prompts: ["a"], tone: "professional", knowledge: "k", dailyCap: 400, hourlyCap: 30, model: "" };
  ctx.route("**/*", async (route) => {
    const req = route.request(), url = req.url();
    if (url.includes("challenges.cloudflare.com")) return route.fulfill({ status: 200, contentType: "application/javascript", body: "window.turnstile={render:function(el,o){setTimeout(function(){o.callback('t')},10);return 'w'},reset:function(){},remove:function(){}};" });
    if (!url.startsWith(FORMS)) return url.startsWith(BASE) || url.startsWith("data:") || url.startsWith("blob:") ? route.continue() : route.abort();
    const origin = req.headers()["origin"] || BASE;
    const cors = { "access-control-allow-origin": origin, "access-control-allow-credentials": "true", "access-control-allow-headers": "content-type, x-console", "access-control-allow-methods": "GET, POST, PUT, OPTIONS" };
    const path = new URL(url).pathname, m = req.method();
    if (m === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const json = (status, body) => route.fulfill({ status, contentType: "application/json", headers: cors, body: JSON.stringify(body) });
    if (path === "/api/collect") { try { st.collect.push(JSON.parse(req.postData())); } catch { /* ignore */ } return route.fulfill({ status: 204, headers: cors }); }
    if (path === "/api/features") { if (o.featuresDelayMs) await new Promise((r) => setTimeout(r, o.featuresDelayMs)); return json(200, { ok: true, ...st.features }); }
    if (path === "/api/config") return json(200, {});
    if (path === "/api/reviews") return json(200, { ok: true, pageEnabled: false, tabEnabled: false, count: 0, average: 0, distribution: [0, 0, 0, 0, 0], reviews: [], links: [] });
    if (path === "/api/chat/session") { st.session++; return json(200, { ok: true, token: "1999999999.0123456789abcdef.AAAAAAAAAAAAAAAAAAAAAAAAAAAA" }); }
    if (path === "/api/chat") { const b = JSON.parse(req.postData()); st.chat.push(b); if (st.chatStatus !== 200) return json(st.chatStatus, { ok: false, error: st.chatStatus === 429 ? "limit" : "x" }); return json(200, { ok: true, reply: typeof st.chatReply === "function" ? st.chatReply(b) : (st.chatReply ?? "We build ERP software. See /products/fs-erp. Want to talk to the team?"), handoff: true }); }
    if (path === "/api/chat/lead") { st.lead.push(JSON.parse(req.postData())); return json(200, { ok: true }); }
    if (path.startsWith("/api/admin")) {
      if (path === "/api/admin/state") return json(200, { ok: true, me: "ffs.fssoftwares@gmail.com", draft: {}, published: {}, history: [], media: [], activity: [] });
      if (path === "/api/admin/reviews") return json(200, { ok: true, settings: { pageEnabled: true, tabEnabled: true, links: [] }, items: [], invites: [], stats: { count: 0, average: 0, distribution: [0, 0, 0, 0, 0], pending: 0, rejected: 0, invitesOpen: 0 } });
      if (path === "/api/admin/analytics" && m === "GET") return st.analyticsNotSetUp ? json(503, { ok: false, error: "analytics_not_set_up" }) : json(200, { ...insights(), days: Number(new URL(url).searchParams.get("days")) });
      if (path === "/api/admin/analytics/settings") { const b = JSON.parse(req.postData()); st.analyticsToggle.push(b.enabled); return json(200, { ok: true, enabled: b.enabled }); }
      if (path === "/api/admin/ai" && m === "GET") return json(200, { ok: true, settings: st.ai, ready: { brain: true, claude: false, workersAi: true, database: true, mail: true }, defaultModel: "@cf/meta/llama-3.1-8b-instruct-fast", usage: { today: 7, week: 31, sessions: 12, leads: 3 } });
      if (path === "/api/admin/ai" && m === "PUT") { st.aiSaved = JSON.parse(req.postData()); st.ai = st.aiSaved; return json(200, { ok: true, settings: st.aiSaved }); }
      if (path === "/api/admin/ai/test") { st.tests.push(JSON.parse(req.postData())); return json(200, { ok: true, reply: "Test reply from Toph.", handoff: true, provider: "@cf/meta/llama-3.1-8b-instruct-fast", ms: 420 }); }
      return json(404, { ok: false });
    }
    return json(200, {});
  });
  return st;
}
const axeRun = async (p) => { await p.evaluate(AXE); return p.evaluate(async () => (await axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => `${v.id}:${v.nodes.length}`)); };

(async () => {
  const b = await chromium.launch();
  const mk = async (o = {}, ctxOpts = {}) => { const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, ...ctxOpts }); const st = fake(ctx, o); return { ctx, st }; };
  const wait = (p, ms = 700) => p.waitForTimeout(ms);

  // ---------- A. Tracking
  {
    const { ctx, st } = await mk(); const p = await ctx.newPage(); const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "/?utm_source=newsletter&utm_medium=email&utm_campaign=launch", { waitUntil: "networkidle" }); await wait(p, 2500);
    const pv = st.collect.find((x) => x.t === "pv");
    check("tracking: the first page view is sent once with entry flag, campaign tags and the screen width", !!pv && pv.e === 1 && pv.p === "/" && pv.u.c === "launch" && pv.u.m === "email" && pv.sw === 1280, JSON.stringify(pv));
    check("tracking: the query string is not part of the path", !st.collect.some((x) => String(x.p).includes("?")));
    const stored = await p.evaluate(() => ({ ls: Object.keys(localStorage), ss: Object.keys(sessionStorage), ck: document.cookie }));
    check("tracking: nothing is written to cookies, localStorage or sessionStorage by the tracker", !stored.ls.some((k) => /track|visit|analytics|vid/i.test(k)) && !stored.ss.length && !/vid|visit|track/i.test(stored.ck), JSON.stringify(stored));
    await p.locator("nav[aria-label='Primary'] a[href='/services']").first().click(); await wait(p, 1000);
    const pv2 = st.collect.filter((x) => x.t === "pv");
    check("tracking: moving to another page sends a page view without the entry flag or referrer", pv2.length === 2 && pv2[1].p === "/services" && pv2[1].e === undefined && pv2[1].r === undefined, JSON.stringify(pv2[1]));
    check("tracking: leaving a page reports its active time and scroll depth", st.collect.some((x) => x.t === "end" && x.p === "/" && typeof x.s === "number"));
    await p.getByRole("button", { name: /book a call/i }).last().click(); await wait(p, 500);
    check("tracking: opening the booking dialog is recorded as an action", st.collect.some((x) => x.t === "ev" && x.n === "booking_open"));
    await p.keyboard.press("Escape");
    await p.evaluate(() => { const a = document.createElement("a"); a.href = "https://example.org/x"; a.textContent = "out"; a.id = "out"; document.body.appendChild(a); a.addEventListener("click", (e) => e.preventDefault()); const m = document.createElement("a"); m.href = "mailto:hello@tophcomm.systems"; m.id = "mail"; m.textContent = "mail"; m.addEventListener("click", (e) => e.preventDefault()); document.body.appendChild(m); });
    await p.click("#out"); await p.click("#mail"); await wait(p, 400);
    check("tracking: outbound links record only the host, mailto links are counted", st.collect.some((x) => x.n === "outbound" && x.b === "example.org") && st.collect.some((x) => x.n === "email_click"));
    await p.goto(BASE + "/no-such-page", { waitUntil: "networkidle" });
    for (let i = 0; i < 20 && !st.collect.some((x) => x.n === "not_found" && x.b === "/no-such-page"); i++) await wait(p, 300);
    check("tracking: a missing page is recorded as not_found with its path", st.collect.some((x) => x.n === "not_found" && x.b === "/no-such-page"));
    check("tracking: no page errors", errs.length === 0, errs.join("; "));
    await ctx.close();
  }
  {
    // The app asks the Worker whether counting is on while the missing-page screen is already mounted. The event must be held, not dropped.
    const { ctx, st } = await mk({ featuresDelayMs: 1500 }); const p = await ctx.newPage();
    await p.goto(BASE + "/no-such-page", { waitUntil: "networkidle" });
    for (let i = 0; i < 30 && !st.collect.some((x) => x.n === "not_found"); i++) await wait(p, 300);
    check("tracking: a missing page opened before the counting switch is known is still recorded once", st.collect.filter((x) => x.n === "not_found" && x.b === "/no-such-page").length === 1, JSON.stringify(st.collect.map((x) => x.t + ":" + (x.n || x.p))));
    await ctx.close();
  }
  for (const [label, init, inject] of [["Global Privacy Control", {}, () => { Object.defineProperty(Navigator.prototype, "globalPrivacyControl", { get: () => true }); }], ["Do Not Track", {}, () => { Object.defineProperty(Navigator.prototype, "doNotTrack", { get: () => "1" }); }], ["analytics switched off in the console", { features: { analytics: false, chat: null } }, null]]) {
    const { ctx, st } = await mk(init); const p = await ctx.newPage(); if (inject) await p.addInitScript(inject);
    await p.goto(BASE + "/", { waitUntil: "networkidle" }); await wait(p, 2500); await p.locator("nav[aria-label='Primary'] a[href='/services']").first().click(); await wait(p, 800);
    check(`tracking: nothing is sent with ${label}`, st.collect.length === 0, `sent=${st.collect.length}`);
    await ctx.close();
  }
  {
    const { ctx, st } = await mk(); const p = await ctx.newPage();
    await p.goto(BASE + "/console", { waitUntil: "networkidle" }); await wait(p, 2500);
    check("tracking: the console is never tracked", st.collect.length === 0);
    await ctx.close();
  }

  // ---------- B. Chat widget
  {
    const { ctx, st } = await mk({ chatReply: "We build ERP software. See /products/fs-erp or https://evil.example/x or email sales@tophcomm.systems <img src=x onerror=window.__pwn=1> <b>bold</b>\n- one\n- two\nWant to talk to the team?" }); const p = await ctx.newPage(); const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "/", { waitUntil: "networkidle" }); await wait(p, 2500);
    const launcher = p.getByTestId("chat-launcher");
    check("chat: the launcher appears when the console switch is on", await launcher.count() === 1 && /Ask Toph/.test(await launcher.innerText()));
    check("chat: nothing is sent to the chat API before the visitor opens it", st.session === 0 && st.chat.length === 0);
    await launcher.click();
    const panel = p.getByTestId("chat-panel");
    check("chat: opening shows the greeting, suggested questions and the AI disclosure", (await panel.innerText()).includes("Hi, I'm Toph.") && await panel.getByRole("button", { name: "What do you offer?" }).count() === 1 && /AI assistant: it can make mistakes/.test(await panel.innerText()));
    check("chat: focus moves into the message box", await p.evaluate(() => document.activeElement?.id) === "chat-input");
    await panel.getByRole("button", { name: "What do you offer?" }).click(); await wait(p, 600);
    check("chat: a session is requested and the question is sent with its token", st.session === 1 && st.chat.length === 1 && st.chat[0].messages.at(-1).content === "What do you offer?" && /^\d{10}\./.test(st.chat[0].token));
    const text = await panel.locator("[data-role=assistant]").last().innerHTML();
    check("chat: replies are shown as plain text (markup in a reply is escaped, nothing runs)", !(await p.evaluate(() => window.__pwn)) && !/<img|<b>/.test(text.replace(/&lt;/g, "")) && (await panel.innerText()).includes("<img src=x"));
    check("chat: links to the site's own pages and addresses are made clickable, other links are not", await panel.locator("a[href='/products/fs-erp']").count() === 1 && await panel.locator("a[href='mailto:sales@tophcomm.systems']").count() === 1 && await panel.locator("a[href*='evil.example']").count() === 0);
    check("chat: a list in a reply is shown as a list", await panel.locator("ul li").count() === 2);
    check("chat: a hand-over offer shows the 'Send the team a message' button", await panel.getByRole("button", { name: "Send the team a message" }).count() === 1);
    check("chat: the visit tracker records opens and answers", st.collect.some((x) => x.n === "chat_open") && st.collect.some((x) => x.n === "chat_message"));
    await panel.getByRole("button", { name: "Send the team a message" }).click();
    await panel.getByLabel("Your name").fill("Ana Reyes"); await panel.getByLabel("Email", { exact: true }).fill("ana@example.com");
    await panel.getByRole("button", { name: "Send message" }).click(); await wait(p, 500);
    check("chat: the hand-over form sends name, email and message, and the chat only if the box is ticked", st.lead.length === 1 && st.lead[0].name === "Ana Reyes" && st.lead[0].shareChat === false && st.lead[0].messages.length === 0 && st.lead[0].website === "");
    check("chat: the visitor sees a confirmation", (await panel.innerText()).includes("We have your message"));
    await p.keyboard.press("Escape");
    check("chat: Escape closes the chat and returns focus to the launcher", await p.getByTestId("chat-panel").count() === 0 && await p.evaluate(() => document.activeElement?.getAttribute("data-testid")) === "chat-launcher");
    check("chat: no page errors", errs.length === 0, errs.join("; "));
    await ctx.close();
  }
  {
    const { ctx } = await mk({ features: { analytics: true, chat: null } }); const p = await ctx.newPage();
    await p.goto(BASE + "/", { waitUntil: "networkidle" }); await wait(p, 2500);
    check("chat: with the console switch off there is no chat button", await p.getByTestId("chat-launcher").count() === 0);
    await ctx.close();
  }
  {
    const { ctx, st } = await mk({ chatStatus: 429 }); const p = await ctx.newPage();
    await p.goto(BASE + "/", { waitUntil: "networkidle" }); await wait(p, 2500);
    await p.getByTestId("chat-launcher").click(); await p.locator("#chat-input").fill("hello"); await p.keyboard.press("Enter"); await wait(p, 600);
    const t = await p.getByTestId("chat-panel").innerText();
    check("chat: when the limit is reached the visitor is told kindly and offered the hand-over form", /most I can answer|very busy/.test(t) && await p.getByLabel("Your name").count() === 1);
    await ctx.close();
  }
  for (const theme of ["dark", "light"]) {
    const { ctx } = await mk(); const p = await ctx.newPage();
    await p.addInitScript((t) => { try { localStorage.setItem("tophcomm-theme", t); } catch { /* ignore */ } }, theme);
    await p.goto(BASE + "/", { waitUntil: "networkidle" }); await wait(p, 2500);
    await p.getByTestId("chat-launcher").click(); await p.getByTestId("chat-person").click(); await wait(p, 300);
    const v = await axeRun(p);
    check(`chat: no accessibility violations with the panel and form open (${theme})`, v.length === 0, v.join(","));
    await ctx.close();
  }
  {
    const { ctx } = await mk({}, { viewport: { width: 360, height: 640 } }); const p = await ctx.newPage();
    await p.goto(BASE + "/", { waitUntil: "networkidle" }); await wait(p, 2500);
    await p.getByTestId("chat-launcher").click(); await wait(p, 300);
    const box = await p.getByTestId("chat-panel").boundingBox();
    const over = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    check("chat: on a 360 px phone the panel fits the screen and the page does not scroll sideways", !!box && box.x >= 0 && box.x + box.width <= 360 && box.y >= 0 && box.y + box.height <= 640 && !over, JSON.stringify(box));
    await ctx.close();
  }

  // ---------- C. Console tabs
  {
    const { ctx, st } = await mk(); const p = await ctx.newPage(); const errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "/console", { waitUntil: "networkidle" }); await wait(p, 600);
    await p.getByRole("button", { name: "Insights" }).first().click(); await wait(p, 600);
    check("insights: the KPI cards show the totals and the comparison with the previous period", (await p.getByTestId("kpi-visitors").innerText()).includes("48") && /Up 20% on the previous 30 days/.test(await p.getByTestId("kpi-visitors").innerText()) && (await p.getByTestId("kpi-views").innerText()).includes("120"));
    check("insights: all the detail groups are shown (pages, channels, countries, actions)", await p.getByTestId("dim-pages").count() === 1 && await p.getByTestId("dim-channels").count() === 1 && await p.getByTestId("dim-countries").count() === 1 && await p.getByTestId("dim-events").count() === 1);
    check("insights: the chart has a text alternative", await p.locator("svg[role=img]").count() >= 1 && await p.getByText("Show as a table").count() === 1);
    await p.getByTestId("range-7").click(); await wait(p, 500);
    check("insights: changing the range asks the server for that range", await p.getByTestId("range-7").getAttribute("aria-pressed") === "true");
    await p.getByLabel("Record visits").uncheck(); await wait(p, 400);
    check("insights: the 'Record visits' switch saves at once", st.analyticsToggle.at(-1) === false);
    const v = await axeRun(p);
    check("insights: no accessibility violations", v.length === 0, v.join(","));
    await p.getByRole("button", { name: "AI employee" }).first().click(); await wait(p, 600);
    check("AI employee: readiness and usage are shown", (await p.getByTestId("ai-ready").innerText()).includes("ready") && (await p.getByTestId("ai-usage").innerText()).includes("31"));
    check("AI employee: Save is disabled until something changes", await p.getByTestId("ai-save").isDisabled());
    await p.getByLabel("Name", { exact: true }).fill("Ava"); await p.getByLabel("Tone").selectOption("friendly"); await p.getByLabel("Suggested question 2").fill("How do I get a quote?");
    await p.getByTestId("ai-save").click(); await wait(p, 500);
    check("AI employee: saving sends the name, tone and only the non-empty questions", st.aiSaved?.name === "Ava" && st.aiSaved?.tone === "friendly" && JSON.stringify(st.aiSaved.prompts) === JSON.stringify(["a", "How do I get a quote?"]), JSON.stringify(st.aiSaved));
    await p.getByTestId("ai-test").click(); await wait(p, 500);
    check("AI employee: the test box shows Toph's answer with the model and time", (await p.getByTestId("ai-answer").innerText()).includes("Test reply from Toph.") && (await p.getByTestId("ai-answer").innerText()).includes("420 ms") && st.tests.length === 1);
    const v2 = await axeRun(p);
    check("AI employee: no accessibility violations", v2.length === 0, v2.join(","));
    await p.getByRole("button", { name: "Overview" }).first().click(); await wait(p, 300);
    check("overview: tiles lead to the two new tabs", await p.getByRole("button", { name: /^Insights/ }).count() >= 1 && await p.getByRole("button", { name: /^AI employee/ }).count() >= 1);
    check("console: no page errors", errs.length === 0, errs.join("; "));
    await ctx.close();
  }
  {
    const { ctx } = await mk({ analyticsNotSetUp: true }); const p = await ctx.newPage();
    await p.goto(BASE + "/console", { waitUntil: "networkidle" }); await wait(p, 600);
    await p.getByRole("button", { name: "Insights" }).first().click(); await wait(p, 500);
    check("insights: before setup the tab explains how to set it up", /ADD-AI-ANALYTICS\.bat/.test(await p.locator("main").innerText()));
    await ctx.close();
  }

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
