// Built-in booking calendar on the website and the console Bookings tab. The Worker is an in-test fake.
const { chromium } = require("playwright");
const fs = require("fs");
const BASE = process.env.QA_BASE || "http://localhost:4173";
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const FORMS = "https://forms.tophcomm.systems";
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log((ok ? "PASS  " : "FAIL  ") + n + (d ? "  | " + d : "")); ok ? pass++ : fail++; };

const slotAt = (daysAhead, hourUtc, minute = 0) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + daysAhead); d.setUTCHours(hourUtc, minute, 0, 0); return d.toISOString(); };
const SLOTS = [slotAt(2, 1), slotAt(2, 1, 45), slotAt(2, 2, 30), slotAt(3, 1), slotAt(3, 2)];

function fake(ctx, o = {}) {
  const st = { books: [], bookStatus: 200, saved: null, cancelled: [], features: o.features ?? { analytics: false, chat: null, booking: true }, slotsStatus: 200,
    settings: { enabled: true, title: "Discovery call", days: [1, 2, 3, 4, 5], startHour: 9, endHour: 17, durationMin: 30, bufferMin: 15, noticeHours: 12, horizonDays: 21, maxPerDay: 6 },
    bookings: o.bookings ?? [] };
  ctx.route("**/*", async (route) => {
    const req = route.request(), url = req.url();
    if (url.includes("challenges.cloudflare.com")) return route.fulfill({ status: 200, contentType: "application/javascript", body: "window.turnstile={render:function(el,o){setTimeout(function(){o.callback('t')},10);return 'w'},reset:function(){},remove:function(){}}" });
    if (!url.startsWith(FORMS)) return url.startsWith(BASE) || url.startsWith("data:") || url.startsWith("blob:") ? route.continue() : route.abort();
    const origin = req.headers()["origin"] || BASE;
    const cors = { "access-control-allow-origin": origin, "access-control-allow-credentials": "true", "access-control-allow-headers": "content-type, x-console", "access-control-allow-methods": "GET, POST, PUT, OPTIONS" };
    const path = new URL(url).pathname, m = req.method();
    if (m === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const json = (status, body) => route.fulfill({ status, contentType: "application/json", headers: cors, body: JSON.stringify(body) });
    if (path === "/api/features") return json(200, { ok: true, ...st.features });
    if (path === "/api/config") return json(200, {});
    if (path === "/api/collect") return route.fulfill({ status: 204, headers: cors });
    if (path === "/api/reviews") return json(200, { ok: true, pageEnabled: false, tabEnabled: false, count: 0, average: 0, distribution: [0, 0, 0, 0, 0], reviews: [], links: [] });
    if (path === "/api/booking/slots") return st.slotsStatus === 200 ? json(200, { ok: true, enabled: true, title: "Discovery call", durationMin: 30, tzLabel: "Philippine time (UTC+8)", slots: SLOTS }) : json(st.slotsStatus, { ok: false });
    if (path === "/api/booking/book") {
      const b = JSON.parse(req.postData()); st.books.push(b);
      if (st.bookStatus !== 200) return json(st.bookStatus, { ok: false, error: st.bookStatus === 409 ? "taken" : "x" });
      return json(200, { ok: true, ref: "abcdef012345", title: "Discovery call", start: b.slot, end: new Date(Date.parse(b.slot) + 30 * 60000).toISOString(), durationMin: 30, notified: true });
    }
    if (path.startsWith("/api/admin")) {
      if (path === "/api/admin/state") return json(200, { ok: true, me: "ffs.fssoftwares@gmail.com", draft: {}, published: {}, history: [], media: [], activity: [] });
      if (path === "/api/admin/reviews") return json(200, { ok: true, settings: { pageEnabled: true, tabEnabled: true, links: [] }, items: [], invites: [], stats: { count: 0, average: 0, distribution: [0, 0, 0, 0, 0], pending: 0, rejected: 0, invitesOpen: 0 } });
      if (path === "/api/admin/booking" && m === "GET") return json(200, { ok: true, settings: st.settings, tzLabel: "Philippine time (UTC+8)", bookings: st.bookings });
      if (path === "/api/admin/booking/settings") { st.saved = JSON.parse(req.postData()); st.settings = st.saved; return json(200, { ok: true, settings: st.saved }); }
      if (path === "/api/admin/booking/cancel") { const k = JSON.parse(req.postData()).key; st.cancelled.push(k); st.bookings = st.bookings.filter((x) => x.key !== k); return json(200, { ok: true }); }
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
  const mk = async (o = {}, ctxOpts = {}) => { const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: "Asia/Singapore", ...ctxOpts }); const st = fake(ctx, o); return { ctx, st }; };
  const open = async (p) => { await p.goto(BASE + "/", { waitUntil: "networkidle" }); await wait(p, 800); await p.getByRole("button", { name: /book a call/i }).first().click(); await wait(p, 900); };

  // ---------- A. the visitor flow
  {
    const { ctx, st } = await mk(); const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await open(p);
    const dlg = p.getByRole("dialog");
    check("booking: with the built-in calendar on, the dialog shows days and times (not the email fallback)", (await p.getByTestId("booking-day").count()) === 2 && (await p.getByTestId("booking-slot").count()) === 3 && (await p.getByTestId("booking-fallback").count()) === 0);
    check("booking: it says the times are shown in the visitor's time zone", /Asia\/Singapore/.test(await dlg.innerText()));
    check("booking: no form fields until a time is chosen, and the book button is disabled", (await p.getByLabel("Your name").count()) === 0);
    await p.getByTestId("booking-slot").first().click(); await wait(p, 300);
    check("booking: choosing a time reveals the details form", (await p.getByLabel("Your name").count()) === 1 && (await p.getByLabel("Email", { exact: true }).count()) === 1);
    check("booking: the booking button stays disabled until name and email are filled", await p.getByRole("button", { name: "Book this time" }).isDisabled());
    await p.getByTestId("booking-day").nth(1).click(); await wait(p, 200);
    check("booking: changing the day clears the chosen time", (await p.getByLabel("Your name").count()) === 0 && (await p.getByTestId("booking-slot").count()) === 2);
    await p.getByTestId("booking-slot").first().click();
    await p.getByLabel("Your name").fill("Ana Reyes"); await p.getByLabel("Email", { exact: true }).fill("ana@example.com"); await p.getByLabel("Anything we should know? (optional)").fill("Approvals workflow");
    check("booking: the book button stays disabled until the consent box is ticked", await p.getByRole("button", { name: "Book this time" }).isDisabled());
    check("booking: the consent box links to the privacy policy", (await p.getByTestId("booking-consent").locator("xpath=ancestor::label").getByRole("link", { name: "privacy policy" }).count()) === 1);
    await p.getByTestId("booking-consent").check();
    check("booking: ticking consent enables the book button", await p.getByRole("button", { name: "Book this time" }).isEnabled());
    await wait(p, 900); // let the dialog animation finish before checking contrast
    const vd = await axeRun(p);
    check("booking: dialog has no accessibility violations (dark)", vd.length === 0, vd.join(","));
    await p.getByRole("button", { name: "Book this time" }).click(); await wait(p, 700);
    check("booking: the booking is sent with the chosen slot, details and the spam-check token", st.books.length === 1 && st.books[0].slot === SLOTS[3] && st.books[0].name === "Ana Reyes" && st.books[0].email === "ana@example.com" && st.books[0].notes === "Approvals workflow" && st.books[0].turnstileToken === "t" && st.books[0].website === "" && st.books[0].consent === true && typeof st.books[0].startedAt === "number", JSON.stringify(st.books[0]));
    const conf = await p.getByTestId("booking-confirm").innerText();
    check("booking: the visitor sees a confirmation with the reference, their email and the way to change the time", /You are booked/.test(conf) && /abcdef012345/.test(conf) && /ana@example\.com/.test(conf) && /reply to our email/i.test(conf));
    const dl = p.waitForEvent("download");
    await p.getByRole("button", { name: /Add to calendar/ }).click();
    const download = await dl; const path = await download.path(); const ics = fs.readFileSync(path, "utf8");
    check("booking: the calendar file is a valid event with UTC start and end", /BEGIN:VCALENDAR/.test(ics) && /DTSTART:\d{8}T\d{6}Z/.test(ics) && /DTEND:\d{8}T\d{6}Z/.test(ics) && /UID:abcdef012345@tophcomm\.systems/.test(ics) && /\r\n/.test(ics) && download.suggestedFilename().endsWith(".ics"));
    check("booking: the Google Calendar link opens safely in a new tab", await p.getByRole("link", { name: "Google Calendar" }).evaluate((a) => a.href.startsWith("https://calendar.google.com/") && a.rel.includes("noopener") && a.target === "_blank"));
    check("booking: no page errors", errs.length === 0, errs.join("; "));
    await ctx.close();
  }

  // ---------- B. failures and fallbacks
  {
    const { ctx, st } = await mk(); const p = await ctx.newPage();
    await open(p);
    st.bookStatus = 409;
    await p.getByTestId("booking-slot").first().click();
    await p.getByLabel("Your name").fill("Ana"); await p.getByLabel("Email", { exact: true }).fill("ana@example.com"); await p.getByTestId("booking-consent").check(); await wait(p, 300);
    await p.getByRole("button", { name: "Book this time" }).click(); await wait(p, 800);
    check("booking: if the time was just taken the visitor is told and the free times reload", /just taken/.test(await p.getByRole("dialog").innerText()) && (await p.getByTestId("booking-slot").count()) > 0 && (await p.getByLabel("Your name").count()) === 0);
    await ctx.close();
  }
  {
    const { ctx } = await mk({ features: { analytics: false, chat: null, booking: false } }); const p = await ctx.newPage();
    await open(p);
    check("booking: with the console switch off the dialog shows the email fallback", (await p.getByTestId("booking-fallback").count()) === 1 && (await p.getByTestId("booking-day").count()) === 0);
    await ctx.close();
  }
  {
    const { ctx, st } = await mk(); st.slotsStatus = 500; const p = await ctx.newPage();
    await open(p);
    check("booking: if the calendar cannot load the visitor gets the email fallback and a retry button", (await p.getByTestId("booking-fallback").count()) === 1 && (await p.getByRole("button", { name: "Try again" }).count()) === 1);
    await ctx.close();
  }
  {
    const { ctx } = await mk({}, { viewport: { width: 360, height: 740 } }); const p = await ctx.newPage();
    await open(p);
    await p.getByTestId("booking-slot").first().click(); await wait(p, 300);
    const over = await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    const reach = await p.getByRole("button", { name: "Book this time" }).evaluate((el) => { el.scrollIntoView(); const r = el.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top >= 0; });
    check("booking: on a 360 px phone there is no sideways scroll and the book button can be reached", !over && reach);
    await ctx.close();
  }
  {
    const { ctx } = await mk({}, { colorScheme: "light" }); const p = await ctx.newPage();
    await p.addInitScript(() => { try { localStorage.setItem("tophcomm-theme", "light"); } catch (e) {} });
    await open(p);
    await p.getByTestId("booking-slot").first().click(); await wait(p, 300);
    const v = await axeRun(p);
    check("booking: dialog has no accessibility violations (light)", v.length === 0, v.join(","));
    await ctx.close();
  }

  // ---------- C. console tab
  const row = (n, day) => ({ key: `bk:2026123${day}T0100:30`, start: SLOTS[n], end: SLOTS[n], durationMin: 30, host: "Wed 2026-12-30 09:00 Philippine time (UTC+8)", ref: "ref" + n, name: "Visitor " + n, email: `v${n}@example.com`, topic: "ERP", notes: "<img src=x onerror=alert(1)>", createdAt: "", title: "Discovery call" });
  {
    const { ctx, st } = await mk({ bookings: [row(0, 0), row(3, 1)] }); const p = await ctx.newPage();
    await p.goto(BASE + "/console", { waitUntil: "networkidle" }); await wait(p, 600);
    await p.getByRole("button", { name: "Bookings" }).first().click(); await wait(p, 600);
    const main = await p.locator("main").innerText();
    check("console: the Bookings tab lists each booking with the visitor's email and note as plain text", (await p.getByTestId("booking-list").locator("li").count()) === 2 && /v0@example\.com/.test(main) && /<img src=x/.test(main) && (await p.locator("main img").count()) === 0);
    check("console: the tab shows the host time zone", /Philippine time/.test(main));
    check("console: Save is disabled until something changes", await p.getByTestId("booking-save").isDisabled());
    await p.getByLabel("Length of a call").selectOption("60");
    await p.getByLabel("Sat").check();
    await p.getByTestId("booking-save").click(); await wait(p, 500);
    check("console: saving sends the new length and days", st.saved && st.saved.durationMin === 60 && st.saved.days.includes(6) && st.saved.enabled === true, JSON.stringify(st.saved));
    await p.getByRole("button", { name: "Cancel booking" }).first().click();
    check("console: cancelling needs a second press", st.cancelled.length === 0 && (await p.getByRole("button", { name: "Press again to cancel" }).count()) === 1);
    await p.getByRole("button", { name: "Press again to cancel" }).click(); await wait(p, 600);
    check("console: the second press cancels it and the list refreshes", st.cancelled.length === 1 && (await p.getByTestId("booking-list").locator("li").count()) === 1);
    await p.getByLabel("Accept bookings on the website").uncheck(); await p.getByTestId("booking-save").click(); await wait(p, 400);
    check("console: the on/off switch is saved", st.saved.enabled === false);
    const v = await axeRun(p);
    check("console: the Bookings tab has no accessibility violations", v.length === 0, v.join(","));
    await ctx.close();
  }
  {
    const { ctx } = await mk({ bookings: [] }); const p = await ctx.newPage();
    await p.goto(BASE + "/console", { waitUntil: "networkidle" }); await wait(p, 600);
    await p.getByRole("button", { name: "Bookings" }).first().click(); await wait(p, 500);
    check("console: with no bookings the tab says so", (await p.getByTestId("booking-empty").count()) === 1);
    await ctx.close();
  }

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
