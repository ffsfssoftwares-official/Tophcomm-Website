// Web edition in real Electron: with no reachable site it shows the offline page, stays hardened, and never navigates away.
//   cd desktop-win && xvfb-run -a node test/web.e2e.cjs
const { _electron } = require("../../node_modules/playwright");
const path = require("node:path");
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log((ok ? "PASS  " : "FAIL  ") + n + (d ? "  | " + d : "")); ok ? pass++ : fail++; };

(async () => {
  const app = await _electron.launch({ executablePath: require(path.resolve(__dirname, "..", "node_modules", "electron")), args: [".", "--no-sandbox"], cwd: path.resolve(__dirname, "..") });
  await app.evaluate(({ shell }) => { global.__opened = []; shell.openExternal = async (u) => { global.__opened.push(u); }; });
  const win = await app.firstWindow();
  await win.waitForSelector("h1", { timeout: 45000 });
  check("unreachable site shows the offline page", (await win.locator("h1").innerText()) === "You are offline", win.url());
  check("offline page is the bundled file, not a remote URL", win.url().startsWith("file:") && win.url().endsWith("offline.html"));
  check("web edition uses the site title", (await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle())).includes("Tophcomm Systems"));
  check("page has no Node access", await win.evaluate(() => typeof window.require === "undefined" && typeof window.process === "undefined"));
  await win.evaluate(() => { window.location.href = "https://example.com/"; });
  await win.waitForTimeout(600);
  check("navigating the offline page to a foreign site is blocked", win.url().startsWith("file:"), win.url());
  await win.evaluate(() => { window.location.href = "app://tophcomm/"; });
  await win.waitForTimeout(600);
  check("the app:// protocol is not reachable from the web edition", win.url().startsWith("file:"), win.url());
  await app.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("HARNESS ERROR", e); process.exit(2); });
