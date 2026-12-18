#!/usr/bin/env node
// Audits the BUILT site (dist/) for things that must never ship. Run after `npm run build`. Exits 1 on any failure.
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";

const DIST = "dist";
if (!existsSync(DIST)) { console.error("Run `npm run build` first."); process.exit(1); }

const files = [];
(function walk(d) { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? walk(p) : files.push(p); } })(DIST);
const text = (p) => readFileSync(p, "utf8");
const isText = (p) => /\.(html|js|css|json|txt|xml|webmanifest|svg)$/.test(p);

let fails = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && detail ? "  | " + detail : ""}`); if (!ok) fails++; };

const html = text(join(DIST, "index.html"));
const textFiles = files.filter(isText);

check("no source maps shipped", !files.some((f) => f.endsWith(".map")));
check("no .env, key or log files", !files.some((f) => /(^|\/)(\.env|.*\.(pem|key|log))$/.test(f)));

const secret = /((?<![A-Za-z0-9+/])sk_live_[A-Za-z0-9]{10,}|(?<![A-Za-z0-9+/_])re_[A-Za-z0-9]{24,}|(?<![A-Za-z0-9+/])AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|ghp_[A-Za-z0-9]{30,}|xox[baprs]-[A-Za-z0-9-]{10,})/;
const leaked = textFiles.filter((f) => secret.test(text(f)));
check("no secret-shaped strings in any built file", leaked.length === 0, leaked.join(", "));

// Vendor chunks (react-router, the Spline runtime) contain harmless default localhost strings; only first-party output is checked.
const vendor = /(react|physics|gaussian-splat|spline|three|vendor)[-.]/;
const local = textFiles.filter((f) => !vendor.test(f.split("/").pop()) && !f.includes("sw.js") && !f.includes("workbox") && /https?:\/\/(localhost|127\.0\.0\.1)/.test(text(f)));
check("no localhost URLs in first-party files", local.length === 0, local.join(", "));

// CSP
const csp = (html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/) ?? [])[1] ?? "";
check("CSP meta present", csp.length > 0);
check("CSP: default-src 'self'", /default-src 'self'/.test(csp));
check("CSP: no unsafe-inline or unsafe-eval in script-src", !/script-src[^;]*'unsafe-(inline|eval)'/.test(csp));
check("CSP: object-src 'none' and base-uri 'self'", /object-src 'none'/.test(csp) && /base-uri 'self'/.test(csp));
check("CSP: form-action restricted", /form-action 'self'/.test(csp));
const allowed = ["'self'", "https://challenges.cloudflare.com", "https://static.cloudflareinsights.com", "https://www.googletagmanager.com"];
const scriptHosts = ((csp.match(/script-src([^;]*)/) ?? [])[1] ?? "").trim().split(/\s+/).filter((t) => !t.startsWith("'sha256-") && !t.startsWith("'wasm"));
const extra = scriptHosts.filter((h) => !allowed.includes(h));
check("CSP: script-src allows only the known hosts", extra.length === 0, extra.join(" "));

// inline scripts must be hash-allowed
const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)].filter((m) => !/type="(application\/ld\+json|application\/json)"/.test(m[1]));
const hashes = new Set([...csp.matchAll(/'sha256-([^']+)'/g)].map((m) => m[1]));
const unhashed = inline.filter((m) => !hashes.has(createHash("sha256").update(m[2]).digest("base64")));
check("every inline script is allowed by hash", unhashed.length === 0, `${unhashed.length} not covered`);
check("no inline event handlers (onclick=...) in the HTML shell", !/\son[a-z]+\s*=\s*["']/.test(html));

// external resources must be https and from known hosts
const ext = [...html.matchAll(/(?:src|href)="(https?:\/\/[^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith("https://tophcomm.systems"));
const badExt = ext.filter((u) => u.startsWith("http://"));
check("no plain-http resources in the shell", badExt.length === 0, badExt.join(", "));
check("no third-party scripts or styles in the shell", !/<(script|link)[^>]+(src|href)="https?:\/\/(?!tophcomm\.systems)[^"]*\.(js|css)/.test(html));

// crawling
const robots = existsSync(join(DIST, "robots.txt")) ? text(join(DIST, "robots.txt")) : "";
const live = !/noindex/.test(html);
check("robots.txt matches the indexing mode", live ? /Disallow: \/console/.test(robots) && !/^Disallow: \/$/m.test(robots) : /^Disallow: \/$/m.test(robots), live ? "live build" : "hold-back build");
const sitemap = existsSync(join(DIST, "sitemap.xml")) ? text(join(DIST, "sitemap.xml")) : "";
check("sitemap lists no console or admin URL", !/console|admin|design-lab/.test(sitemap));
// every sitemap route has its own static shell (so GitHub Pages answers 200, not the 404 fallback), canonical matching
const routes = [...sitemap.matchAll(/<loc>https:\/\/tophcomm\.systems([^<]*)<\/loc>/g)].map((m) => m[1] || "/");
const shellProblems = [];
for (const r of routes) {
  const f = join(DIST, ...r.split("/").filter(Boolean), "index.html");
  if (!existsSync(f)) { shellProblems.push(`${r} (missing)`); continue; }
  const h = text(f);
  const canon = [...h.matchAll(/rel="canonical" href="([^"]*)"/g)].map((m) => m[1]);
  const want = `https://tophcomm.systems${r === "/" ? "/" : r}`;
  if (canon.length !== 1 || canon[0] !== want) shellProblems.push(`${r} (canonical ${canon.join(",") || "none"})`);
  if (!/<title>[^<]+<\/title>/.test(h) || (r !== "/" && /<title>Tophcomm Systems \| FS Softwares: /.test(h))) shellProblems.push(`${r} (generic title)`);
}
check(`all ${routes.length} sitemap routes have a static HTML shell with its own title and canonical`, routes.length > 0 && shellProblems.length === 0, shellProblems.slice(0, 5).join("; "));
check("security.txt present with an Expires date in the future", existsSync(join(DIST, ".well-known/security.txt")) && (() => { const m = text(join(DIST, ".well-known/security.txt")).match(/Expires:\s*(\S+)/); return m && new Date(m[1]) > new Date(); })());
check("CNAME file present for the custom domain", existsSync(join(DIST, "CNAME")) && text(join(DIST, "CNAME")).trim() === "tophcomm.systems");

// docs stay in sync with what is built
const docs = readFileSync("docs/cloudflare-headers.md", "utf8");
for (const h of hashes) check(`docs/cloudflare-headers.md carries the CSP hash ${h.slice(0, 10)}...`, docs.includes(`sha256-${h}`));

console.log(fails ? `\n${fails} security check(s) FAILED` : "\nSecurity check passed");
process.exit(fails ? 1 : 0);
