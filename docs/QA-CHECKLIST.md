# QA Checklist and Recorded Results

Prepared by Fritz F. Suarez, CLSSMBB®, CPM®, CLMP®, CLSCM®, CISSP®, PMP® — FS Softwares
Run date: 2026-12-16. Environment: Linux container, Chromium via Playwright, production build served with `vite preview`.

## Automated results (all re-runnable)

| Check | Result |
|---|---|
| TypeScript strict typecheck | Clean |
| Production build | Succeeds; initial JS chunk about 73 KB gzip |
| PWA precache | 44 entries, about 795 KB (app shell only; 3D runtime cached on demand) |
| Route crawl: 34 routes at 1440 px | 0 structure problems (one h1, title, description, canonical, lang, image alts) |
| Console and page errors | 0 |
| Horizontal overflow at 360 / 768 / 1024 / 1440 / 1920 px | 0 problems |
| axe-core (WCAG A/AA, moderate and above) in the dark theme and in the light theme | **0 violations in each** |
| Browser interaction suite | **73 passed, 0 failed** (includes 10 Facet theme checks: dark default, toggle, persistence before first paint, hero stays dark, invalid stored value, blocked storage) |
| Form Worker behaviour suite | 19 of 19 passed (mocked KV, Turnstile, mail) |
| Tauri navigation allow-list | 6 of 6 passed (isolated test crate) |

### What the interaction suite covers

Hero content and CTAs; all seven nav links; booking dialog open and Escape-to-close; Command-K search (find, navigate, empty state); 3D runtime not downloaded on mobile or with reduced motion, downloaded on desktop; mobile menu (links, focus trap, navigate and close); product filters with URL sync, deep-linked search, compare tray (max 3) and drawer table; full 5-step quote wizard (per-step validation, malformed email, review step, payload shape, Turnstile token, honeypot, time-trap safe, no personal data in sessionStorage, progress cleared on success); contact form validation, submit and payload keys; newsletter signup; friendly fallback when the API is unreachable; CSP meta content, no inline scripts, `rel=noopener` on external links, no CSP violations on the home page.

### Defects found by this QA and fixed

1. Booking dialog: the Cal iframe took initial focus, so Escape did nothing. Focus now stays on the dialog and is returned if the embed grabs it on load.
2. Forms: when an error message disappeared on blur, the button below moved and the click was lost (the first Continue click did nothing after a validation error). Error slots now reserve their height.
3. Mobile hero showed an unrecognisable blurred crop. A dedicated portrait poster replaces it.
4. `/downloads` overflowed at 360 px; scrollable code block was not keyboard-focusable; Turnstile wrapper had a prohibited `aria-label`; heading order on list pages; nested complementary landmarks. All fixed.
5. PWA initially precached 8.3 MB; now 720 KB.

## Manual visual review

Home (desktop, tablet, mobile), products, product detail, services, quote wizard, contact, downloads and the mobile menu were inspected as screenshots at 390, 768 and 1440 px. No layout breakage found after the fixes above.

## NOT verified here (must be checked before or at launch)

- **Windows installer build.** The Tauri crate was not compiled in this environment (no WebKitGTK, and the target is Windows). The navigation allow-list logic is tested in isolation. The first CI run on `windows-latest` is the real test; follow `RELEASE-CHECKLIST.md`.
- **Real third-party services in production.** Turnstile, Cal.com, the Cloudflare Worker with live KV and mail, Cloudflare Web Analytics, and the Spline scene were stubbed or blocked in tests.
- **Lighthouse scores.** Not measured locally. The `lighthouse.yml` workflow runs against the deployed site; target 95 or higher on performance, accessibility, best practices and SEO.
- **Authoritative security headers.** Only the CSP meta fallback is testable locally. Verify the Cloudflare Transform Rules with securityheaders.com and Mozilla Observatory after DNS is live.
- **Legal text.** Privacy, Terms and Cookies are drafts and need review by qualified counsel.
- **Screen reader pass.** Automated axe checks and keyboard behaviour are covered; a manual NVDA or VoiceOver pass is still recommended.

## Dependency security (2026-12-16)

An audit run during the hardening pass found six high-severity advisories in production dependencies (the original exact pins pre-dated them). All were resolved:

| Package | Change | Note |
|---|---|---|
| react-router-dom | 6.28.0 to 7.18.7 | v6 had open-redirect and path-matching ReDoS advisories whose full fix exists only in v7 |
| dompurify | 3.2.1 to 3.5.1 | multiple sanitizer-bypass advisories; deprecated `@types/dompurify` removed |
| zod | 3.23.8 to 4.6.7 | memory-exhaustion advisory; schemas migrated, `jitless` enabled so the strict CSP raises no eval violation |
| @hookform/resolvers, react-hook-form | 3.9.1 to 5.9.2, 7.53.2 to 7.93.0 | required for zod 4 |
| postcss | 8.4.49 to 8.5.35 | |
| wrangler (Worker, dev tool) | 3.90.0 to 4.173.1 | the Worker's own zod also moved to 4.6.7 |

Result: `npm audit --omit=dev` reports **0 vulnerabilities** for both the site and the Worker. The full site tree still reports dev-server-only advisories in vite 5 and related build plugins; their fixes require major upgrades of build tooling, the dev server is never deployed, and they are tracked by Dependabot. The deploy workflow gates on production dependencies only.

## Re-running the checks

```bash
npm run build
npm test
```

Output (screenshots, crawl JSON) goes to `qa/.out/`, which is git-ignored.

## Design lab (four concepts x two themes)

- Browser suite: 89 checks, including the design lab route, concept switching, persistence, `?design=` validation, invalid stored values, theme-color follows the concept, and the hero staying dark in a light page.
- `node qa/designs.cjs`: 4 designs x 2 themes x 11 routes = 88 page states, accessibility (axe, WCAG 2.1 AA), overflow and console errors, all clean.
- Live-mode build (`VITE_SITE_LIVE=true VITE_DESIGN=navygold`): the design is fixed, `?design=` and stored choices are ignored, `/design-lab` is a 404, no picker or footer link, and the theme-script hash is unchanged by the environment variables.

## Facet standalone page (`standalone/tophcomm-facet.html`)

Checked in headless Chromium with software WebGL: 20 interaction checks pass (rest state, hover lift of exactly one shard, shatter to the definitions view, Back and Escape reassembly, selectable text, theme switch and persistence, no console problems). Reviewed visually at 1440 px dark and light, 390 px phone (including the definitions view and the Back sliver), and the reduced-motion fallback. **Not verified:** real GPU frame rate, Safari and Firefox, and the CDN fetch of three.js and Inter on a live connection (the test rig served both from local copies of the same pinned versions).

## Lighthouse (local, production build, 2026-12-16)

Run against `vite preview` with Lighthouse 12 (mobile = default throttling, desktop preset). Real scores on Cloudflare will differ, so re-run `.github/workflows/lighthouse.yml` after launch.

| Page | Mobile perf | Desktop perf | Accessibility | Best practices | SEO |
|---|---|---|---|---|---|
| Home | 86 | 100 | 100 | 100 | 100 |
| Products | 94 | 100 | 100 | 100 | 100 |
| Get a quote | 89 | 100 | 100 | 100 | 100 |

Defects found by this run and fixed: two canonical tags and two meta descriptions on every page (the static ones in `index.html` are now marked `data-rh` so Helmet replaces them), a 0.1 layout shift on the footer (route fallback now reserves a full screen), the render-blocking theme script (now inline, allowed by CSP hash), and the validation library loading on every page (the footer signup now loads when the footer is near the viewport). Remaining mobile cost is script evaluation of the React shell (TBT about 100 to 370 ms on throttled CPU).

## Responsive navbar fix (2026-12-16)

A screenshot review of the light theme at 1280 px showed the logo wordmark overlapping the first nav link; the full nav needs about 1280 px and was being shown from 768 px, so flex-shrink squeezed it. The full nav now starts at 1280 px (below that the menu button is used) and the spacing is tighter until 1536 px. The crawl now checks, at 360, 768, 1024, 1440 and 1920 px, that the primary nav groups never overlap or leave the viewport (measured on the painted text, which a plain scroll-width check misses), and that every page has exactly one canonical tag and one meta description.

## Hand-off page (`docs/handoff/Tophcomm-Launch-Handoff.html`)

26 automated checks pass (repeated three times): no console problems, no network requests, 0 axe violations in dark and light, decisions and content review (21 items), secret detection blocks export (resend and Turnstile-secret style values, tokens, private keys), JSON export and restore round-trip, copy and download, persistence across reload, restore rejects foreign JSON and JSON containing secrets, theme toggle, keyboard skip link, no overflow at 390 px. **Not verified:** clipboard behaviour in Safari and Firefox (a manual Ctrl+C fallback is shown), and printing.
