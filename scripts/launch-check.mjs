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
// Owner decisions (hand-off, 2026-12-17): go live on the target date with sample copy and the template scene.
// All of it stays editable in the console, so these are reminders, not blockers.
add("INFO", !config.includes("Slk6b8kz3LRlKiyk"), "Spline scene is your own (template scene kept by owner decision)", "Console > Design studio > Home page 3D scene");

for (const f of ["services", "products", "solutions", "insights"]) {
  const t = read(`src/data/${f}.ts`);
  add("INFO", !/SAMPLE (COPY|EDITORIAL)/.test(t), `${f} wording is final (sample copy accepted for launch)`, "Console > Content: reword or hide any item");
}
add("INFO", !/Role title is sample copy/.test(read("src/data/team.ts")), "Team title, bio and photo confirmed", "Console > Content > Team: edit text, add a photo, add members");

add("BLOCKER", !read("workers/contact-form/wrangler.toml").includes("REPLACE_WITH_KV_NAMESPACE_ID"), "Worker KV namespace id set (forms, rate limiting and the console need it)", "npm run cloudflare:bootstrap, or: wrangler kv namespace create FORMS_KV, then paste the id into workers/contact-form/wrangler.toml");
add("INFO", !!process.env.VITE_TURNSTILE_SITE_KEY, "Turnstile site key set as an Actions variable (or in Console > Integrations)", "Forms cannot verify visitors until one of the two is set");
add("INFO", !!process.env.VITE_CAL_LINK && process.env.VITE_CAL_LINK !== "tophcomm/discovery-call", "Cal.com booking link is a real event (or set in Console > Integrations)", "Create the event, set username/slug");
add("INFO", !!process.env.VITE_DESIGN, "Final design concept pinned at build (VITE_DESIGN), or chosen in Console > Design studio", "Until chosen, the built-in Facet Glass design is used");
add("INFO", process.env.VITE_SITE_LIVE !== "false", "Site is set to be indexed (the deploy workflow defaults VITE_SITE_LIVE to true)", "Set the Actions variable VITE_SITE_LIVE=false to hold the site back as noindex");

const secDate = /Expires:\s*(\S+)/.exec(read("public/.well-known/security.txt"))?.[1];
const days = secDate ? (Date.parse(secDate) - Date.now()) / 864e5 : -1;
add("BLOCKER", days > 30, "security.txt expiry is more than 30 days away", "Update Expires in public/.well-known/security.txt");

add("INFO", /linkedin\.com\/company\/tophcommsystems/.test(config), "Social profile links added", "Console > Site and contact");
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
