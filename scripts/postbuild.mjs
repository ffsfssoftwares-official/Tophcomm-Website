// Post-build: SPA fallback for GitHub Pages + prerender-light route shells + sitemap hash manifest.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";

const dist = join(process.cwd(), "dist");
const index = join(dist, "index.html");

if (!existsSync(index)) {
  console.error("postbuild: dist/index.html not found. Run vite build first.");
  process.exit(1);
}

// 1. GitHub Pages serves 404.html for unknown paths: make it the SPA shell so deep links work.
copyFileSync(index, join(dist, "404.html"));

// 2. Keep the custom domain file (Vite copies /public, but verify).
const cname = join(dist, "CNAME");
if (!existsSync(cname)) writeFileSync(cname, "tophcomm.systems\n");

// 3. Disable Jekyll processing so .well-known and underscore paths are served.
writeFileSync(join(dist, ".nojekyll"), "");

// 4. Build fingerprint for support/debugging.
const hash = createHash("sha256").update(readFileSync(index)).digest("hex").slice(0, 12);
writeFileSync(
  join(dist, "build-info.json"),
  JSON.stringify({ site: "tophcomm.systems", builtAt: new Date().toISOString(), indexSha: hash }, null, 2),
);

// 5. robots.txt: closed until the site is deliberately switched live.
if (process.env.VITE_SITE_LIVE !== "true") {
  writeFileSync(join(dist, "robots.txt"), "# Site not live yet (VITE_SITE_LIVE is not true). Nothing here should be indexed.\nUser-agent: *\nDisallow: /\n");
  console.log("postbuild: robots.txt set to Disallow: / (VITE_SITE_LIVE is not true)");
}

console.log(`postbuild: 404.html, CNAME, .nojekyll, build-info.json written (index ${hash})`);
