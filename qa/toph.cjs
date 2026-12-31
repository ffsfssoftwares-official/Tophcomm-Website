// Toph's 3D avatar and the guided questions (chat widget + Console > AI employee editor). The Worker is an in-test fake.
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = process.env.QA_BASE || "http://localhost:4173";
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const FORMS = "https://forms.tophcomm.systems";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log((ok ? "PASS  " : "FAIL  ") + n + (d ? "  | " + d : "")); ok ? pass++ : fail++; };

const FLOW = (over = {}) => ({
  ok: true, enabled: true, closed: false, intro: "Pick a topic or type your question.",
  questions: [
    { id: "start", text: "What would you like help with?", options: [
      { id: "services", label: "Our services", answer: "We cover telecom, ERP and security. See /services", topic: "Services", next: "more", handoff: false },
      { id: "support", label: "I need support", answer: "Tell us what is not working.", topic: "Support", next: "", handoff: true },
      { id: "sec", label: "Report a security issue", answer: "Please use /security", topic: "Security report", next: "", handoff: false },
    ] },
    { id: "more", text: "Anything else about services?", options: [{ id: "price", label: "Pricing", answer: "Prices depend on scope. Ask for a quote: /get-quote", topic: "", next: "", handoff: false }] },
  ], ...over,
});

function fake(ctx, o = {}) {
  const st = { flowReqs: 0, chat: [], session: 0, flow: o.flow === undefined ? FLOW() : o.flow, flowSaved: null,
    ai: { enabled: true, name: "Toph", greeting: "Hi", prompts: ["a"], tone: "professional", knowledge: "k", dailyCap: 400, hourlyCap: 30, model: "" },
    adminFlow: o.adminFlow ?? { enabled: true, intro: "Hello", questions: [{ id: "start", text: "Help with?", options: [{ id: "a", label: "Services", answer: "See /services", afterHours: "Closed, back {{nextOpen}}", topic: "Services", next: "", handoff: false }] }] } };
  ctx.route("**/*", async (route) => {
    const req = route.request(), url = req.url();
    if (url.includes("challenges.cloudflare.com")) return route.fulfill({ status: 200, contentType: "application/javascript", body: "window.turnstile={render:function(el,o){setTimeout(function(){o.callback('t')},10);return 'w'},reset:function(){},remove:function(){}};" });
    if (!url.startsWith(FORMS)) return url.startsWith(BASE) || url.startsWith("data:") || url.startsWith("blob:") ? route.continue() : route.abort();
    const origin = req.headers()["origin"] || BASE;
    const cors = { "access-control-allow-origin": origin, "access-control-allow-credentials": "true", "access-control-allow-headers": "content-type, x-console", "access-control-allow-methods": "GET, POST, PUT, OPTIONS" };
    const path = new URL(url).pathname, m = req.method();
    if (m === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const json = (status, body) => route.fulfill({ status, contentType: "application/json", headers: cors, body: JSON.stringify(body) });
    if (path === "/api/features") return json(200, { ok: true, analytics: false, booking: false, chat: { name: "Toph", greeting: "Hi, I'm Toph.", prompts: ["What do you offer?"] } });
    if (path === "/api/chat/flow") { st.flowReqs++; return st.flow === "error" ? json(500, { ok: false }) : json(200, st.flow); }
    if (path === "/api/chat/session") { st.session++; return json(200, { ok: true, token: "1999999999.0123456789abcdef.AAAAAAAAAAAAAAAAAAAAAAAAAAAA" }); }
    if (path === "/api/chat") { const b = JSON.parse(req.postData()); st.chat.push(b); return json(200, { ok: true, reply: "We build ERP software.", handoff: false }); }
    if (path === "/api/config") return json(200, {});
    if (path === "/api/collect") return route.fulfill({ status: 204, headers: cors });
    if (path === "/api/reviews") return json(200, { ok: true, pageEnabled: false, tabEnabled: false, count: 0, average: 0, distribution: [0, 0, 0, 0, 0], reviews: [], links: [] });
    if (path.startsWith("/api/admin")) {
      if (path === "/api/admin/state") return json(200, { ok: true, me: "ffs.fssoftwares@gmail.com", draft: {}, published: {}, history: [], media: [], activity: [] });
      if (path === "/api/admin/ai" && m === "GET") return json(200, { ok: true, settings: st.ai, ready: { brain: true, claude: false, workersAi: true, database: true, mail: true }, defaultModel: "m", usage: { today: 1, week: 2, sessions: 3, leads: 0 } });
      if (path === "/api/admin/flow" && m === "GET") return json(200, { ok: true, settings: st.adminFlow, topics: ["General enquiry", "Services", "Products & demo", "Partnerships", "Support", "Security report"], limits: { questions: 8, options: 6 }, now: { manila: "Thu 31 Dec 2026, 17:50 Philippine time", closed: true, rule: "After hours" } });
      if (path === "/api/admin/flow" && m === "PUT") { st.flowSaved = JSON.parse(req.postData()); const kept = { ...st.flowSaved, questions: st.flowSaved.questions.map((q) => ({ ...q, options: q.options.filter((x) => x.label.trim() && (x.answer.trim() || x.handoff || x.next)) })).filter((q) => q.text.trim() && q.options.length) }; st.adminFlow = kept; return json(200, { ok: true, settings: kept }); }
      return json(404, { ok: false });
    }
    return json(200, {});
  });
  return st;
}
const axeRun = async (p) => { await p.evaluate(AXE); return p.evaluate(async () => (await axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => `${v.id}:${v.nodes.length}`)); };
const wait = (p, ms = 500) => p.waitForTimeout(ms);

(async () => {
  const b = await chromium.launch();
  const mk = async (o = {}, ctxOpts = {}) => { const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: "Asia/Singapore", ...ctxOpts }); const st = fake(ctx, o); return { ctx, st }; };
  const home = async (p) => { await p.goto(BASE + "/", { waitUntil: "networkidle" }); await wait(p, 2500); };

  // ---------- A. avatar, flow buttons, answers
  {
    const { ctx, st } = await mk(); const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await home(p);
    const launcher = p.getByTestId("chat-launcher");
    check("avatar: the Ask Toph button carries the 3D avatar", (await launcher.getByTestId("toph-avatar").count()) === 1 && /Ask Toph/.test(await launcher.innerText()));
    check("avatar: it is decorative, hidden from screen readers", (await launcher.getByTestId("toph-avatar").getAttribute("aria-hidden")) === "true");
    check("flow: the questions are not requested before the visitor opens the chat", st.flowReqs === 0);
    await launcher.click(); await wait(p, 700);
    const panel = p.getByTestId("chat-panel");
    check("flow: opening the chat requests the questions once", st.flowReqs === 1);
    check("avatar: the panel shows it in the header and large on the welcome screen", (await panel.getByTestId("toph-avatar").count()) === 2 && (await panel.getByTestId("chat-hero").count()) === 1);
    check("flow: the intro line and the first question with its three buttons are shown", /Pick a topic or type your question/.test(await panel.innerText()) && (await panel.getByTestId("chat-flow-option").count()) === 3 && /What would you like help with\?/.test(await panel.innerText()));
    check("flow: the starter prompts are replaced by the guided buttons", (await panel.getByRole("button", { name: "What do you offer?" }).count()) === 0);
    await panel.getByTestId("chat-flow-option").first().click(); await wait(p, 400);
    const txt = await panel.innerText();
    check("flow: choosing a button shows the visitor's choice and the answer", /Our services/.test(txt) && /We cover telecom, ERP and security/.test(txt));
    check("flow: a page path in the answer becomes a link on this site", (await panel.getByRole("link", { name: "/services" }).count()) === 1);
    check("flow: the follow-on question appears with its own buttons", /Anything else about services\?/.test(txt) && (await panel.getByTestId("chat-flow-option").count()) === 1);
    check("flow: no request goes to the AI for a button press", st.chat.length === 0 && st.session === 0);
    check("avatar: the header avatar shows the talking state after an answer", (await panel.getByTestId("toph-avatar").first().getAttribute("data-state")) === "talking");
    await wait(p, 2600);
    check("avatar: it returns to idle afterwards", (await panel.getByTestId("toph-avatar").first().getAttribute("data-state")) === "idle");
    await panel.getByTestId("chat-flow-option").first().click(); await wait(p, 300);
    check("flow: at the end of a path there is a restart button and no buttons", (await panel.getByTestId("chat-flow-restart").count()) === 1 && (await panel.getByTestId("chat-flow-option").count()) === 0);
    await panel.getByTestId("chat-flow-restart").click(); await wait(p, 200);
    check("flow: restart shows the first question again", (await panel.getByTestId("chat-flow-option").count()) === 3);
    // typing a real question afterwards: guided exchanges must not reach the AI
    await panel.locator("#chat-input").fill("hello there"); await p.keyboard.press("Enter"); await wait(p, 700);
    check("flow: the AI receives only the typed question, never the guided exchanges", st.chat.length === 1 && st.chat[0].messages.length === 1 && st.chat[0].messages[0].content === "hello there", JSON.stringify(st.chat[0]?.messages));
    check("flow: the AI reply is shown after the guided answers", /We build ERP software/.test(await panel.innerText()));
    check("no page errors in the chat flow", errs.length === 0, errs.join("|"));
    await ctx.close();
  }

  // ---------- B. hand-over with a topic
  {
    const { ctx, st } = await mk(); const p = await ctx.newPage();
    await home(p); await p.getByTestId("chat-launcher").click(); await wait(p, 600);
    const panel = p.getByTestId("chat-panel");
    await panel.getByRole("button", { name: "I need support" }).click(); await wait(p, 400);
    check("handover: a hand-over answer opens the message form in the chat", (await panel.getByRole("form", { name: "Send the team a message" }).count()) === 1);
    const link = panel.getByRole("link", { name: /Open the contact form/ });
    check("handover: it links to the contact form with the topic chosen", (await link.getAttribute("href")) === "/contact?topic=Support", await link.getAttribute("href"));
    await link.click(); await wait(p, 1200);
    check("handover: the contact form opens with that topic already selected", p.url().includes("/contact?topic=Support") && (await p.locator("#c-topic").inputValue()) === "Support");
    check("handover: the chat closes when the visitor moves to the form", (await p.getByTestId("chat-panel").count()) === 0);
    await ctx.close();
  }

  // ---------- C. closed wording, flow off, flow error
  {
    const { ctx } = await mk({ flow: FLOW({ closed: true }) }); const p = await ctx.newPage();
    await home(p); await p.getByTestId("chat-launcher").click(); await wait(p, 600);
    check("closed: the header says the team is offline but Toph can still help", /Team offline/.test(await p.getByTestId("chat-panel").innerText()));
    await ctx.close();
  }
  for (const [label, flow] of [["switched off", { ok: true, enabled: false }], ["unavailable", "error"]]) {
    const { ctx } = await mk({ flow }); const p = await ctx.newPage();
    await home(p); await p.getByTestId("chat-launcher").click(); await wait(p, 600);
    const panel = p.getByTestId("chat-panel");
    check(`flow ${label}: the chat still works with the starter question and no guided buttons`, (await panel.getByTestId("chat-flow-option").count()) === 0 && (await panel.getByRole("button", { name: "What do you offer?" }).count()) === 1);
    await ctx.close();
  }

  // ---------- D. motion
  {
    const { ctx } = await mk({}, { reducedMotion: "reduce" }); const p = await ctx.newPage();
    await home(p); await p.getByTestId("chat-launcher").click(); await wait(p, 500);
    const a = p.getByTestId("chat-panel").getByTestId("toph-avatar").first();
    check("motion: with reduced motion the avatar is switched to its still version", (await a.getAttribute("data-motion")) === "off");
    await p.mouse.move(40, 40); await wait(p, 300);
    check("motion: and it does not follow the pointer", ((await a.evaluate((el) => el.style.getPropertyValue("--tx"))) || "0") === "0");
    await ctx.close();
  }
  {
    const { ctx } = await mk(); const p = await ctx.newPage();
    await home(p); await p.getByTestId("chat-launcher").click(); await wait(p, 600);
    const a = p.getByTestId("chat-panel").getByTestId("chat-hero").getByTestId("toph-avatar");
    check("motion: by default the avatar is animated", (await a.getAttribute("data-motion")) === "on");
    await p.mouse.move(2, 2); await wait(p, 400);
    const left = Number(await a.evaluate((el) => el.style.getPropertyValue("--tx")));
    await p.mouse.move(1270, 790); await wait(p, 400);
    const right = Number(await a.evaluate((el) => el.style.getPropertyValue("--tx")));
    check("motion: the head and eyes turn toward the pointer", left < 0 && right >= 0 && left !== right, `left=${left} right=${right}`);
    await ctx.close();
  }

  // ---------- E. keyboard, phone width, contrast
  {
    const { ctx } = await mk(); const p = await ctx.newPage();
    await home(p); await p.getByTestId("chat-launcher").click(); await wait(p, 600);
    await p.keyboard.press("Tab"); await p.keyboard.press("Tab");
    await p.getByTestId("chat-flow-option").first().focus(); await p.keyboard.press("Enter"); await wait(p, 400);
    check("keyboard: a guided button can be pressed with Enter", /We cover telecom/.test(await p.getByTestId("chat-panel").innerText()));
    await p.keyboard.press("Escape"); await wait(p, 300);
    check("keyboard: Escape closes the chat and focus returns to the launcher", (await p.getByTestId("chat-panel").count()) === 0 && (await p.evaluate(() => document.activeElement?.getAttribute("data-testid"))) === "chat-launcher");
    await ctx.close();
  }
  {
    const { ctx } = await mk({}, { viewport: { width: 360, height: 740 } }); const p = await ctx.newPage();
    await home(p); await p.getByTestId("chat-launcher").click(); await wait(p, 600);
    const over = await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    const box = await p.getByTestId("chat-panel").boundingBox();
    check("phone: at 360 px there is no sideways scroll and the panel fits the screen", !over && box && box.x >= 0 && box.x + box.width <= 361 && box.y >= 0 && box.y + box.height <= 741, JSON.stringify(box));
    await ctx.close();
  }
  for (const scheme of ["dark", "light"]) {
    const { ctx } = await mk({}, { colorScheme: scheme }); const p = await ctx.newPage();
    await p.addInitScript((t) => { try { localStorage.setItem("tophcomm-theme", t); } catch (e) {} }, scheme);
    await home(p); await p.getByTestId("chat-launcher").click(); await wait(p, 1000);
    const v = await axeRun(p);
    check(`a11y: the open chat with the avatar and guided buttons has no violations (${scheme})`, v.length === 0, v.join(","));
    await p.getByTestId("chat-close").click(); await wait(p, 300);
    const v2 = await axeRun(p);
    check(`a11y: the launcher with the avatar has no violations (${scheme})`, v2.length === 0, v2.join(","));
    await ctx.close();
  }

  // ---------- F. console editor
  {
    const { ctx, st } = await mk(); const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(BASE + "/console", { waitUntil: "networkidle" }); await wait(p, 600);
    await p.getByRole("button", { name: "AI employee" }).first().click(); await wait(p, 700);
    const main = p.locator("main");
    check("console: AI employee shows the Guided questions editor with the current time and rule", /Guided questions/.test(await main.innerText()) && /After hours/.test(await p.getByTestId("flow-now").innerText()));
    check("console: the existing question and button are loaded", (await p.getByTestId("flow-question").count()) === 1 && (await p.getByTestId("flow-option").count()) === 1);
    check("console: Save is disabled until something changes", await p.getByTestId("flow-save").isDisabled());
    await p.getByTestId("flow-add-option").click();
    await p.getByRole("textbox", { name: "Button 2", exact: true }).fill("Book a call");
    await p.getByRole("textbox", { name: "Answer", exact: true }).nth(1).fill("Use Book a call at the top of the page.");
    await p.getByLabel("Contact form topic").nth(1).selectOption("General enquiry");
    await p.getByTestId("flow-add-question").click();
    check("console: a new question appears with one empty button", (await p.getByTestId("flow-question").count()) === 2);
    await p.getByRole("textbox", { name: "Question 2", exact: true }).fill("Which product?");
    await p.getByRole("textbox", { name: "Button 1", exact: true }).nth(1).fill("FS ERP");
    await p.getByRole("textbox", { name: "Answer", exact: true }).nth(2).fill("See /products");
    await p.getByLabel("Then ask").first().selectOption({ label: "Which product?" });
    await p.getByTestId("flow-save").click(); await wait(p, 600);
    const s = st.flowSaved;
    check("console: saving sends every question, button, topic and the jump", s && s.questions.length === 2 && s.questions[0].options.length === 2 && s.questions[0].options[1].label === "Book a call" && s.questions[0].options[1].topic === "General enquiry" && s.questions[0].options[0].next === s.questions[1].id, JSON.stringify(s));
    check("console: the after-hours wording and its variable are kept", s.questions[0].options[0].afterHours === "Closed, back {{nextOpen}}");
    check("console: after saving the button is disabled again", await p.getByTestId("flow-save").isDisabled());
    // an empty question is dropped and the user is told
    await p.getByTestId("flow-add-question").click();
    await p.getByTestId("flow-save").click(); await wait(p, 500);
    check("console: an empty question is left out on save and the list shows the cleaned result", (await p.getByTestId("flow-question").count()) === 2);
    await p.getByRole("button", { name: "Remove question" }).last().click();
    await p.getByTestId("flow-save").click(); await wait(p, 500);
    check("console: removing a question and saving sends one question", st.flowSaved.questions.length === 1);
    await p.getByRole("button", { name: "Move button 1 down" }).click();
    check("console: buttons can be moved", (await p.getByRole("textbox", { name: "Button 1", exact: true }).first().inputValue()) === "Book a call");
    await p.getByLabel("Show guided questions in the chat").uncheck(); await p.getByTestId("flow-save").click(); await wait(p, 500);
    check("console: the on/off switch is saved", st.flowSaved.enabled === false);
    check("no page errors in the console editor", errs.length === 0, errs.join("|"));
    const v = await axeRun(p);
    check("a11y: the console AI employee tab with the editor has no violations", v.length === 0, v.join(","));
    await ctx.close();
  }

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
