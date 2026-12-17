// End-to-end test of the standalone edition in real Electron, under a virtual display:
//   cd desktop-win && npm run stage:site && xvfb-run -a node test/app.e2e.cjs
const { _electron } = require("../../node_modules/playwright");
const path = require("node:path");
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log((ok ? "PASS  " : "FAIL  ") + n + (d ? "  | " + d : "")); ok ? pass++ : fail++; };

(async () => {
  const app = await _electron.launch({ executablePath: require(path.resolve(__dirname, "..", "node_modules", "electron")), args: [".", "--no-sandbox", "--edition=standalone"], cwd: path.resolve(__dirname, "..") });
  // Record every call to shell.openExternal instead of opening anything.
  await app.evaluate(({ shell }) => { global.__opened = []; shell.openExternal = async (u) => { global.__opened.push(u); }; });
  const opened = () => app.evaluate(() => global.__opened.slice());
  const win = await app.firstWindow();
  const errs = [];
  win.on("pageerror", (e) => errs.push(e.message));
  await win.waitForSelector("h1", { timeout: 30000 });
  await win.waitForTimeout(800);

  check("standalone loads the bundled site from app://", win.url().startsWith("app://tophcomm/"), win.url());
  check("home heading renders", /TOPHCOMM/i.test(await win.locator("h1").first().innerText()));
  check("no uncaught page errors", errs.length === 0, errs.join(" | "));

  const prefs = await app.evaluate(({ BrowserWindow }) => { const p = BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences(); return { ci: p.contextIsolation, sb: p.sandbox, ni: p.nodeIntegration, ws: p.webSecurity }; });
  check("hardened web preferences", prefs.ci === true && prefs.sb === true && prefs.ni === false && prefs.ws !== false, JSON.stringify(prefs));
  check("page has no Node access", await win.evaluate(() => typeof window.require === "undefined" && typeof window.process === "undefined" && typeof window.electron === "undefined"));
  check("design lab and picker are off in the app build", (await win.locator('[data-testid="design-switcher"]').count()) === 0 && (await win.evaluate(() => document.documentElement.dataset.designLab)) === "0");

  // Single-page routing inside the bundle
  await win.locator('a[href="/products"]').first().click();
  await win.waitForURL("**/products");
  await win.waitForSelector("h1");
  check("in-app link navigates inside the bundle", win.url() === "app://tophcomm/products", win.url());
  await win.reload();
  await win.waitForSelector("h1");
  check("deep route survives a reload (SPA fallback)", win.url() === "app://tophcomm/products" && (await win.locator("h1").count()) > 0);

  // Protocol handler
  const statuses = await win.evaluate(async () => {
    const get = async (p) => (await fetch(p)).status;
    return { missingAsset: await get("/assets/does-not-exist.js"), traversal: await get("/..%2f..%2fpackage.json"), traversal2: await get("/%2e%2e/package.json"), manifest: await get("/manifest.webmanifest") };
  });
  check("missing asset is a 404", statuses.missingAsset === 404, JSON.stringify(statuses));
  check("path traversal cannot read the app's files", [403, 404].includes(statuses.traversal) && [403, 404].includes(statuses.traversal2), JSON.stringify(statuses));
  const leaked = await win.evaluate(async () => { try { const r = await fetch("/..%2f..%2fpackage.json"); const t = await r.text(); return t.includes("tophcomm-systems-desktop"); } catch { return false; } });
  check("traversal response does not contain package.json", leaked === false);

  // Navigation allow-list
  const before = win.url();
  await win.evaluate(() => { const a = document.createElement("a"); a.id = "ext1"; a.href = "https://example.com/x"; a.textContent = "x"; document.body.appendChild(a); });
  await win.locator("#ext1").click({ noWaitAfter: true });
  await win.waitForTimeout(400);
  check("external https link stays out of the window", win.url() === before, win.url());
  check("external https link opens in the default browser", (await opened()).includes("https://example.com/x"), JSON.stringify(await opened()));

  await win.evaluate(() => { window.location.href = "file:///etc/passwd"; });
  await win.waitForTimeout(400);
  check("file:// navigation is blocked", win.url() === before, win.url());
  await win.evaluate(() => { window.location.href = "http://tophcomm.systems/"; });
  await win.waitForTimeout(400);
  check("plain http to the site is blocked", win.url() === before && !(await opened()).some((u) => u.startsWith("http://")), win.url());
  await win.evaluate(() => { const a = document.createElement("a"); a.id = "ms"; a.href = "ms-msdt:/id PCWDiagnostic"; document.body.appendChild(a); a.click(); });
  await win.waitForTimeout(400);
  check("risky custom protocols never reach the OS", !(await opened()).some((u) => u.startsWith("ms-msdt")), JSON.stringify(await opened()));

  const windowsBefore = app.windows().length;
  await win.evaluate(() => window.open("https://example.com/popup", "_blank"));
  await win.waitForTimeout(500);
  check("window.open never creates a window", app.windows().length === windowsBefore);
  check("window.open https goes to the default browser", (await opened()).includes("https://example.com/popup"));

  await win.evaluate(() => { const a = document.createElement("a"); a.id = "mail"; a.href = "mailto:hello@tophcomm.systems"; document.body.appendChild(a); a.click(); });
  await win.waitForTimeout(300);
  check("mailto links go to the mail app", (await opened()).includes("mailto:hello@tophcomm.systems"));

  // Permissions
  const perm = await win.evaluate(() => new Promise((res) => {
    if (!navigator.geolocation) return res("unsupported");
    navigator.geolocation.getCurrentPosition(() => res("granted"), (e) => res("denied:" + e.code), { timeout: 4000 });
  }));
  check("geolocation is denied", String(perm).startsWith("denied") || perm === "unsupported", String(perm));
  const notif = await win.evaluate(async () => { try { return await Notification.requestPermission(); } catch { return "error"; } });
  check("notifications are not granted", notif !== "granted", String(notif));

  const dev = await app.evaluate(({ BrowserWindow }) => { const wc = BrowserWindow.getAllWindows()[0].webContents; try { wc.openDevTools(); } catch {} return wc.isDevToolsOpened(); });
  check("developer tools cannot be opened", dev === false);

  // Single instance lock
  const locked = await app.evaluate(({ app }) => app.requestSingleInstanceLock());
  check("single-instance lock is held", locked === true);

  await app.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("HARNESS ERROR", e); process.exit(2); });
