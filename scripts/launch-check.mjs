// Lists everything still on placeholder or sample content before the site goes public.
//   node scripts/launch-check.mjs            -> report only (exit 0)
//   node scripts/launch-check.mjs --strict   -> exit 1 while any BLOCKER is open (use for the go-live deploy)
// Reads only files in this repository and environment variables. Prints no secrets.
import { existsSync, readFileSync } from "node:fs";

const strict = process.argv.includes("--strict");
const read = (p) => (existsSync(p) ? readFileSync(p, "utf8") : "");
const items = [];
const add = (level, ok, what, fix) => items.push({ level, ok, what, fix });

const config = read("src/config.ts");
add("BLOCKER", !config.includes("Slk6b8kz3LRlKiyk"), "Spline scene is your own (not the motionsites template)", "Set SPLINE_SCENE_URL in src/config.ts (docs/SPLINE-REPLACEMENT.md)");

for (const f of ["services", "products", "solutions", "insights"]) {
  const t = read(`src/data/${f}.ts`);
  add("BLOCKER", !/SAMPLE (COPY|EDITORIAL)/.test(t), `src/data/${f}.ts is approved copy`, "Review the copy, then delete the SAMPLE header comment");
}
add("BLOCKER", !/Role title is sample copy/.test(read("src/data/team.ts")), "Team title, bio and photo confirmed", "Edit src/data/team.ts, then delete the sample comment");

add("BLOCKER", !read("workers/contact-form/wrangler.toml").includes("REPLACE_WITH_KV_NAMESPACE_ID"), "Worker KV namespace id set", "wrangler kv namespace create RATE_LIMIT, paste the id into workers/contact-form/wrangler.toml");
add("BLOCKER", !!process.env.VITE_TURNSTILE_SITE_KEY, "VITE_TURNSTILE_SITE_KEY set (Actions variable)", "Create a Turnstile widget in Cloudflare; the site key is public");
add("BLOCKER", !!process.env.VITE_CAL_LINK && process.env.VITE_CAL_LINK !== "tophcomm/discovery-call", "VITE_CAL_LINK points to a real Cal.com event", "Create the event, set username/slug");
add("BLOCKER", !!process.env.VITE_DESIGN, "Final design concept pinned (VITE_DESIGN: facet, sentinel, navygold or paper)", "Compare the concepts at /design-lab, then set the Actions variable VITE_DESIGN");
add("BLOCKER", process.env.VITE_SITE_LIVE === "true", "VITE_SITE_LIVE=true (otherwise every page is noindex and robots.txt blocks all)", "Set the Actions variable only on go-live day");

const secDate = /Expires:\s*(\S+)/.exec(read("public/.well-known/security.txt"))?.[1];
const days = secDate ? (Date.parse(secDate) - Date.now()) / 864e5 : -1;
add("BLOCKER", days > 30, "security.txt expiry is more than 30 days away", "Update Expires in public/.well-known/security.txt");

add("INFO", /socials:\s*\[\]/.test(config) === false, "Social profile links added", "Add verified profiles to SITE.socials (empty hides the row)");
add("INFO", !/available:\s*false/.test(read("src/data/downloads.ts")), "Installer downloads published with SHA-256", "After the first desktop release, set url, sha256 and available: true");
const flags = /CONTENT_FLAGS = \{([^}]*)\}/.exec(config)?.[1] ?? "";
add("INFO", /true/.test(flags), "At least one proof section (metrics, logos, testimonials, case studies) is on", "Fill src/data/proof.ts or projects.ts, then flip the flag");
add("INFO", !!process.env.VITE_CF_ANALYTICS_TOKEN, "Cloudflare Web Analytics token set", "Optional; empty disables analytics");

let open = 0, blockers = 0;
for (const i of items) {
  const mark = i.ok ? "ok  " : i.level === "BLOCKER" ? "TODO" : "info";
  console.log(`[${mark}] ${i.what}${i.ok ? "" : `\n        -> ${i.fix}`}`);
  if (!i.ok) { open++; if (i.level === "BLOCKER") blockers++; }
}
console.log(`\n${blockers} blocker(s), ${open - blockers} optional item(s) open.`);
if (strict && blockers) { console.error("launch-check --strict: not ready to go live."); process.exit(1); }
