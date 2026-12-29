// Post-build: SPA fallback for GitHub Pages + prerender-light route shells + sitemap hash manifest.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { buildSync } from "esbuild";
import { pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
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

// 1b. Static route shells. GitHub Pages answers unknown paths with the 404.html fallback AND an HTTP 404 status, which
// search engines may refuse to index. Writing dist/<route>/index.html for every public route makes deep links answer
// 200, with the right title, description and canonical in the first byte. The SPA still renders on top as before.
const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const out = join(tmpdir(), `route-meta-${process.pid}.mjs`);
buildSync({ entryPoints: [join(process.cwd(), "src/lib/route-meta.ts")], bundle: true, format: "esm", platform: "node", outfile: out, alias: { "@": join(process.cwd(), "src") }, logLevel: "error" });
const { routeMetas } = await import(pathToFileURL(out).href);
const base = readFileSync(index, "utf8");
const SITE_URL = "https://tophcomm.systems";
const NAME = "Tophcomm Systems";
const swap = (html, re, to) => {
  if (!re.test(html)) throw new Error(`postbuild: shell template is missing ${re}`);
  return html.replace(re, to);
};
let shells = 0;
for (const m of routeMetas()) {
  const title = `${m.title} | ${NAME}`;
  const url = `${SITE_URL}${m.path}`;
  let h = base;
  h = swap(h, /<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`);
  h = swap(h, /(<meta\s+data-rh="true"\s+name="description"\s+content=")[^"]*(")/, `$1${esc(m.description)}$2`);
  h = swap(h, /(<link data-rh="true" rel="canonical" href=")[^"]*(")/, `$1${url}$2`);
  h = swap(h, /(property="og:title" content=")[^"]*(")/, `$1${esc(title)}$2`);
  h = swap(h, /(<meta\s+data-rh="true"\s+property="og:description"\s+content=")[^"]*(")/, `$1${esc(m.description)}$2`);
  h = swap(h, /(property="og:url" content=")[^"]*(")/, `$1${url}$2`);
  const dir = join(dist, ...m.path.split("/").filter(Boolean));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), h);
  shells++;
}
console.log(`postbuild: ${shells} static route shells written`);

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
