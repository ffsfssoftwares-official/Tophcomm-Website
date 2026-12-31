// Cross-platform test runner: serves the production build, runs both browser suites, always stops the server.
// Usage: npm run build && npm run test:e2e
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const PORT = process.env.QA_PORT || "4173";
const BASE = `http://localhost:${PORT}`;

if (!existsSync(path.join(root, "dist", "index.html"))) {
  console.error("dist/ not found. Run `npm run build` first.");
  process.exit(2);
}

// vite restricts deep imports via "exports", so resolve its CLI from the package folder instead.
const viteBin = path.join(path.dirname(require.resolve("vite/package.json")), "bin", "vite.js");
const server = spawn(process.execPath, [viteBin, "preview", "--port", PORT, "--strictPort", "--host", "127.0.0.1"], {
  cwd: root,
  stdio: ["ignore", "ignore", "inherit"],
});
let serverExited = false;
server.on("exit", () => (serverExited = true));

const stop = () => {
  if (!serverExited) server.kill();
};
process.on("exit", stop);
process.on("SIGINT", () => process.exit(130));

async function waitForServer(timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (serverExited) throw new Error(`Preview server exited early (is port ${PORT} already in use?)`);
    try {
      const res = await fetch(BASE + "/");
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Preview server did not start in time");
}

const run = (file, extra = {}) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(root, "qa", file)], {
      cwd: root,
      stdio: "inherit",
      env: { ...process.env, QA_BASE: BASE, ...extra },
    });
    child.on("exit", (code) => resolve(code ?? 1));
  });

let failed = false;
try {
  await waitForServer();
  for (const [suite, extra] of [["interact.cjs", {}], ["console.cjs", {}], ["insights.cjs", {}], ["booking.cjs", {}], ["followups.cjs", {}], ["toph.cjs", {}], ["compliance.cjs", {}], ["shells.cjs", {}], ["runbook.cjs", {}], ["hub.cjs", {}], ["crawl.cjs", { QA_THEME: "dark" }], ["crawl.cjs", { QA_THEME: "light" }]]) {
    console.log(`\n=== ${suite} ${extra.QA_THEME ? `(${extra.QA_THEME} theme)` : ""} ===`);
    if ((await run(suite, extra)) !== 0) failed = true;
  }
} catch (err) {
  console.error(err.message);
  failed = true;
} finally {
  stop();
}
console.log(failed ? "\nQA FAILED" : "\nQA PASSED");
process.exit(failed ? 1 : 0);
