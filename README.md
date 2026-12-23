# Tophcomm Systems x FS Softwares

Global-tier services and product discovery website for **Tophcomm Systems** (services division) and **FS Softwares** (products division), published at **https://tophcomm.systems**.

**Prepared by Fritz F. Suarez, CLSSMBB®, CPM®, CLMP®, CLSCM®, CISSP®, PMP® — FS Softwares**

Tagline: *Integrated Innovation. Smart Solutions.*

---

## What is in this package

| Path | Purpose |
|---|---|
| `src/` | The website: React 18, TypeScript (strict), Vite, Tailwind, shadcn-style UI |
| `public/` | Static assets, `CNAME`, `robots.txt`, `sitemap.xml`, `.well-known/security.txt`, icons, OG images |
| `workers/contact-form/` | Cloudflare Worker that receives the contact, quote and newsletter forms |
| `desktop/` | Tauri v2 Windows installer shell (web-based and standalone editions) |
| `.github/` | CI/CD: Pages deploy, CodeQL, Lighthouse, desktop release, Dependabot, SECURITY.md |
| `standalone/` | `tophcomm-facet.html`: the whole Facet glass hero as one no-build file (three.js from jsDelivr, dark default, optional light) |
| `docs/` | Deployment, Cloudflare headers, desktop build, Spline replacement, content to-do, QA and release checklists |

## Facet theme (dark default, light optional)

The interface follows the Facet design language: smoked-glass surfaces on #050507, soft lavender accent, light pill buttons that turn green on hover, Inter type (self-hosted). **Dark is the default.** A sun/moon button in the navbar (and the mobile menu) switches to the light theme; the choice is stored in `localStorage` (`tophcomm-theme`) and applied before first paint by `src/lib/theme-init.js`, inlined into `index.html` and allowed in the CSP by its sha256 hash (never `'unsafe-inline'`). Storage being blocked only means the choice lasts for the current visit. The home hero stays dark in both themes because it sits on the 3D scene.

Tokens live in `src/styles/index.css` (`:root` / `[data-theme="dark"]` and `[data-theme="light"]`). Add new colours as tokens, never as hard-coded values, so both themes keep working.

## Windows installers

`desktop-win/` builds two per-user Windows installers (Electron and NSIS): **Web-based** (opens the live site in a hardened window) and **Standalone** (bundles the site for offline use). They build on Linux, and their navigation rules and security settings are covered by unit and end-to-end tests. They are unsigned until you add a code-signing certificate. See `desktop-win/README.md`. A lighter Tauri alternative that also makes MSI packages is in `desktop/`.

## Design lab (choose the final design)

The site ships four design concepts, each with a dark and a light theme: **Facet Glass** (default), **Sentinel Green**, **Navy and Gold** and **Ink and Paper**. While the site is not live, a floating **Design** button (bottom left) previews any concept across every page, and `/design-lab` compares them side by side. `?design=navygold` on any URL previews a concept and remembers it in that browser.

To make a concept final, set the Actions variable `VITE_DESIGN` (for example `navygold`) and deploy. Visitors then always get that concept: the picker, the lab and the `?design=` parameter are switched off once `VITE_SITE_LIVE=true` (set `VITE_DESIGN_LAB=true` to keep them on a private preview). An unknown `VITE_DESIGN` fails the build.

Each concept is a block of colour tokens in `src/styles/index.css` (`[data-design="..."]`), so adding or tuning one never touches components. The id list lives in `src/lib/design-ids.ts`. `node qa/designs.cjs` (with `npm run build` and a preview running) checks every concept, in both themes, on 11 pages for accessibility, overflow and console errors.

## Pages

Home, Services (+ detail), Products (+ detail, filters, compare up to 3), Solutions, Projects, About, Team, Insights (+ articles), Contact, Get a Quote (5-step wizard), Downloads, Security / Trust Center, Privacy, Terms, Cookies, 404. Command-K search runs across everything. Booking uses a Cal.com embed.

## Quick start

```bash
npm ci
cp .env.example .env.local     # public identifiers only, never secrets
npm run dev                    # http://localhost:5173
npm run build                  # typecheck + production build + SPA fallback files
npm run preview                # http://localhost:4173
```

Requires Node 20 or newer.

## Deploying (free tier)

Full runbook: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md). In short:

1. Create a **public** GitHub repository and push this folder. Free GitHub Pages needs a public repo, so nothing secret may be committed.
2. Settings → Pages → Source: **GitHub Actions**. Add `tophcomm.systems` as the custom domain and enforce HTTPS.
3. Point DNS (Cloudflare) at GitHub Pages, enable DNSSEC, add CAA, SPF, DKIM and DMARC records.
4. Apply the response headers from [`docs/cloudflare-headers.md`](docs/cloudflare-headers.md) as Cloudflare Transform Rules. GitHub Pages cannot set headers itself, and `frame-ancestors` only works as a real header.
5. Deploy the form Worker from `workers/contact-form`: create the KV namespace and paste its id into `wrangler.toml`, run `npx wrangler secret put` for `TURNSTILE_SECRET`, `RESEND_API_KEY` and `IP_HASH_SALT`, then `npx wrangler deploy`.
6. Before the first deploy, set GitHub Actions **Variables** (public values only): `VITE_TURNSTILE_SITE_KEY`, `VITE_FORMS_ENDPOINT`, `VITE_CF_ANALYTICS_TOKEN`, `VITE_CAL_LINK`. The Deploy workflow passes them to the build.

## Tests

```bash
npm run build      # the browser suites test the production build
npm test           # Worker behaviour tests (19) + browser tests (89, including the design lab, the theme switch, the not-live noindex gate and the glass glow) + 34-route crawl with axe accessibility checks in both the dark and the light theme
```

`npm test` serves `dist/` itself and stops the server afterwards, on Windows, macOS and Linux. First time only: `npx playwright install chromium`. The same suite runs in CI on every pull request (`.github/workflows/qa.yml`).

## Windows installers

`desktop/` builds two editions with a single Rust codebase:

- **Web-based**: a thin shell that loads the live site (small download, always current).
- **Standalone**: bundles the built site for offline use.

Both ship as `.exe` (NSIS) and `.msi`. Build via the `desktop-release.yml` workflow on a Windows runner. See [`docs/DESKTOP.md`](docs/DESKTOP.md) and [`docs/RELEASE-CHECKLIST.md`](docs/RELEASE-CHECKLIST.md). The site is also an installable PWA.

## Security summary

- Strict Content-Security-Policy (no inline scripts, no `unsafe-eval`; `wasm-unsafe-eval` only for the 3D runtime), plus the full header set in Cloudflare.
- Forms: Cloudflare Turnstile, honeypot, minimum-time trap, strict zod schema re-validated server-side, per-IP hashed rate limit, origin allow-list, body size cap, generic errors, no personal data in logs.
- DOMPurify helpers, URL allow-listing, frame-busting, `rel=noopener` on external links.
- Supply chain: dependencies pinned exactly with a committed lockfile, GitHub Actions pinned by commit SHA, Dependabot, CodeQL, secret scanning, optional CycloneDX SBOM (`npm run sbom`).
- Tauri shell: navigation allow-list, no IPC capability granted to remote content.
- Disclosure: `/.well-known/security.txt`, `/security`, `.github/SECURITY.md`.

## Before public launch

The deploy workflow defaults `VITE_SITE_LIVE` to **true**, so a deploy is indexable. Set the Actions variable to `false` to hold the site back as noindex. `npm run launch-check` lists what is still open. The ordered runbook is [`docs/LAUNCH-DAY.md`](docs/LAUNCH-DAY.md); the service-by-service connection guide is `docs/handoff/Tophcomm-Connector-Hub.html`.

## Console

`/console` edits the design, content, partners, contact details, integrations and media without a rebuild, behind Cloudflare Access. See [`docs/CONSOLE.md`](docs/CONSOLE.md). Day-to-day running, renewals and incident steps: [`docs/OPERATIONS.md`](docs/OPERATIONS.md). Client reviews (invite links, approval, switches): [`docs/REVIEWS.md`](docs/REVIEWS.md). Cloudflare, email and GitHub setup: [`docs/CLOUDFLARE-SETUP.md`](docs/CLOUDFLARE-SETUP.md), [`docs/EMAIL.md`](docs/EMAIL.md), `scripts/github-publish.sh`.


Everything the site cannot know is listed in [`docs/CONTENT-TODO.md`](docs/CONTENT-TODO.md): your own Spline scene, real service/product/team copy and contact details, publishable proof (clients, case studies, metrics), clearance before naming any telecom partner, a code-signing decision, a Turnstile site key, a Cal.com link, a mail API key, higher-resolution logos, and legal review of the privacy, terms and cookies drafts. Proof sections stay hidden until real content exists. No clients, statistics or testimonials are invented.

## Verification status

See [`docs/QA-CHECKLIST.md`](docs/QA-CHECKLIST.md) for exact results and what remains unverified (notably the Windows installer compile and production-only services).

---

© FS Softwares. Prepared by Fritz F. Suarez, CLSSMBB®, CPM®, CLMP®, CLSCM®, CISSP®, PMP®.
