# Release Checklist

Prepared by Fritz F. Suarez, CLSSMBB®, CPM®, CLMP®, CLSCM®, CISSP®, PMP® — FS Softwares

## A. Website release (GitHub Pages)

Follow `docs/LAUNCH-DAY.md` for the order. `npm run launch-check` must show no TODO before you set `VITE_SITE_LIVE=true`.

- [ ] `docs/CONTENT-TODO.md` reviewed; placeholder copy replaced or hidden.
- [ ] `src/config.ts`: `SPLINE_SCENE_URL` is your own scene (see `docs/SPLINE-REPLACEMENT.md`).
- [ ] `CONTENT_FLAGS` switched on only for sections that now have real, publishable content.
- [ ] Repository variables set: `VITE_TURNSTILE_SITE_KEY`, `VITE_CF_ANALYTICS_TOKEN`, `VITE_CAL_LINK`, `VITE_FORMS_ENDPOINT`.
- [ ] `npm ci && npm run build` passes locally.
- [ ] Push to `main`; the **Deploy** workflow publishes to Pages.
- [ ] Custom domain `tophcomm.systems` verified, HTTPS enforced, `www` redirects to the apex.
- [ ] Cloudflare: DNSSEC on, CAA records set, SPF/DKIM/DMARC published, Transform Rules from `docs/cloudflare-headers.md` active.
- [ ] Headers verified: securityheaders.com grade A or better; Mozilla Observatory B+ or better.
- [ ] Worker deployed: KV namespace id set in `wrangler.toml`; secrets `TURNSTILE_SECRET`, `RESEND_API_KEY`, `IP_HASH_SALT` set via `wrangler secret put` (never committed); `ALLOWED_ORIGINS` limited to the live domain.
- [ ] Built site really contains the Turnstile site key (open the live contact form; the spam-check widget must render).
- [ ] Live test of each form (contact, quote, newsletter) delivers mail and respects the rate limit.
- [ ] Lighthouse workflow passes (95 or higher on all four categories).
- [ ] `sitemap.xml` submitted to Google Search Console and Bing Webmaster Tools.
- [ ] `security.txt` expiry date is still in the future.

## B. Windows installers (Electron, built and tested)

- [ ] Decision made on a **code-signing certificate** (EV or OV). The installers are unsigned, so SmartScreen shows "Windows protected your PC" until you sign or build reputation (More info, then Run anyway).
- [ ] Version bumped in `desktop-win/package.json` and `RELEASE_VERSION` in `src/data/downloads.ts` (they must match, because the file names carry the version).
- [ ] Create a version tag (for example `v1.0.0`) to trigger `desktop-win-release.yml`. It runs the unit tests, the Electron end-to-end tests under a virtual display, builds both installers and attaches them with `SHA256SUMS.txt`.
- [ ] Workflow produced two installers: `Tophcomm-Systems-Web-Setup-<version>.exe` and `Tophcomm-Systems-Standalone-Setup-<version>.exe`.
- [ ] On a clean Windows machine (not tested here, because the installers cannot run without Windows): install without admin rights, launch, confirm external links open in the default browser and the Start menu and desktop shortcuts carry the app icon.
- [ ] Web edition: with the network off it shows the offline page, and it opens the site by itself when the network returns.
- [ ] Standalone edition works with the network disabled.
- [ ] Uninstall (Settings, Apps) removes the app folder and both shortcuts.
- [ ] SHA-256 values from `SHA256SUMS.txt` pasted into `src/data/downloads.ts` (`sha256` and `url`), and `available` set to `true`.
- [ ] Redeploy the website so `/downloads` shows the checksums.
- [ ] Verification command on the Downloads page tested: `Get-FileHash .\Tophcomm-Systems-Web-Setup-1.0.0.exe -Algorithm SHA256`.
- [ ] Optional MSI for managed deployment: run `desktop-release.yml` (Tauri) manually. Its Rust code compiles and its unit tests pass on Linux, but it has never been built on Windows.

## C. After launch

- [ ] Monitor Cloudflare Analytics and the Worker logs for abuse (logs contain no personal data by design).
- [ ] Dependabot and CodeQL alerts triaged weekly.
- [ ] Rotate the Turnstile secret and mail API key at least annually.
- [ ] Re-run `docs/QA-CHECKLIST.md` checks after any significant change.
