# Content and configuration to confirm before public launch

> **Update (2026-12-18):** the owner decided to go live with this sample copy and the template 3D scene. Everything below can now be changed **in the console** (`/console`, see `CONSOLE.md`) without a rebuild: wording, hiding items, team photos, partners, contact details, social links, integrations and the 3D scene link. The file paths listed are the built-in defaults.

Everything below is **sample copy or a placeholder**. Nothing invented about clients, partners, results or statistics is published:
those sections are built but hidden by flags in `src/config.ts` until you supply real content.

## Must replace or confirm

| # | Item | Where | Notes |
|---|---|---|---|
| 1 | **Spline 3D scene** | `src/config.ts` → `SPLINE_SCENE_URL` | Currently the motionsites.ai template scene (third-party). Use your own scene or confirm you may use it. See `SPLINE-REPLACEMENT.md`. |
| 2 | Service descriptions (6) | `src/data/services.ts` | Sample copy. Replace with approved wording and real deliverables. |
| 3 | Product and module descriptions | `src/data/products.ts` | Sample copy built from the module list you provided. Confirm features, status ("Early access") and deployment options. |
| 4 | Solutions by industry (4) | `src/data/solutions.ts` | Sample copy. The "Government & Public Sector" page should be removed if you do not serve it. |
| 5 | Team member title | `src/data/team.ts` | Role "Founder" is a placeholder. Add photo, real bio and any other team members. |
| 6 | Insight articles (3) | `src/data/insights.ts` | Starter editorial written for the launch. Review and edit, or replace. |
| 7 | Legal pages | `src/pages/Privacy.tsx`, `Terms.tsx`, `Cookies.tsx` | Working drafts aligned to RA 10173 / GDPR principles. **Have counsel review.** Add legal entity name and registration details if required. |
| 8 | Email addresses | `src/config.ts` | `hello@ sales@ support@ security@tophcomm.systems` must exist (Cloudflare Email Routing). |
| 9 | Cal.com link | `VITE_CAL_LINK` (empty until the event exists; the booking dialog shows email options meanwhile) | Create the Cal.com event and set the real `username/slug`. |
| 10 | Turnstile site key | `VITE_TURNSTILE_SITE_KEY` | Without it the Cloudflare **test** key is used and forms will not verify in production. |
| 11 | Analytics token | `VITE_CF_ANALYTICS_TOKEN` | Optional. Empty = analytics disabled. |
| 12 | Social profile links | `src/config.ts` → `SITE.socials` | Empty = hidden. Add only verified profiles. |
| 13 | Downloads (installer URLs, SHA-256, sizes) | `src/data/downloads.ts` | Set `available: true`, `url` and `sha256` after the first desktop release. |
| 14 | `security.txt` expiry | `public/.well-known/security.txt` | Expires 2027-12-15. Renew yearly. |
| 15 | High-resolution master logos | `public/brand/`, `desktop/app-icon.png` | Logos were supplied as small raster images (~500 px). Provide vector/SVG or 2000 px+ originals for crisp OG images, app icons and print. |

## Hidden until real content exists (flags in `src/config.ts` → `CONTENT_FLAGS`)

- `showMetrics` → fill `METRICS` in `src/data/proof.ts`
- `showClientLogos` → fill `CLIENT_LOGOS`
- `showTestimonials` → fill `TESTIMONIALS` (real, attributable quotes only)
- `showCaseStudies` → fill `PROJECTS` in `src/data/projects.ts`

## Policy decisions applied

- Third-party telecom brand names are **not** shown anywhere on the site until written clearance exists.
- Pricing is "Request quote" only.
- Branding and copyright credit are purely **FS Softwares / Tophcomm Systems**.
