# Launch day, in order

Prepared by Fritz F. Suarez, CLSSMBB®, CPM®, CLMP®, CLSCM®, CISSP®, PMP® — FS Softwares

The site ships with clearly labelled sample content and is **closed to search engines** until you switch it live. Work top to bottom; `npm run launch-check` shows what is still open at any time.

## Hand-off form

`docs/handoff/Tophcomm-Launch-Handoff.html` is a standalone page (no network, saves only in your browser) for confirming decisions, reviewing content item by item, and entering the public identifiers needed above. It refuses to export anything that looks like a secret. Fill it in, copy the summary it generates and send it to Claude.

## 0. See what is left

```bash
npm run launch-check          # report only
node scripts/launch-check.mjs --strict   # exits 1 while any blocker is open
```

## 1. Accounts and DNS (once)

1. GitHub: create the **public** repository `tophcomm-systems` (free Pages needs a public repo), push the project (`docs/DEPLOYMENT.md`, steps 1 to 3). Replace `<OWNER>` in that guide with your account or org name.
2. Cloudflare: add the domain, turn on DNSSEC, add the CAA, SPF, DKIM and DMARC records, then the DNS records from `docs/DEPLOYMENT.md`.
3. Cloudflare Email Routing: create `hello@`, `sales@`, `support@`, `security@tophcomm.systems`.
4. Cloudflare Turnstile: create a widget for `tophcomm.systems`. The **site key** is public; the secret never goes in the repository.
5. Cal.com: create the discovery-call event and note `username/slug`.
6. Resend (or your mail provider): verify the domain and create an API key.

## 2. Form Worker

```bash
cd workers/contact-form
npx wrangler kv namespace create RATE_LIMIT      # paste the id into wrangler.toml
npx wrangler secret put TURNSTILE_SECRET
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put IP_HASH_SALT
npx wrangler deploy
```

## 3. Repository settings (Settings > Secrets and variables > Actions > Variables)

| Variable | Value |
|---|---|
| `VITE_TURNSTILE_SITE_KEY` | the Turnstile site key |
| `VITE_FORMS_ENDPOINT` | `https://forms.tophcomm.systems` |
| `VITE_CAL_LINK` | your Cal.com `username/slug` |
| `VITE_CF_ANALYTICS_TOKEN` | optional |
| `VITE_DESIGN` | the final design concept: `facet`, `sentinel`, `navygold` or `paper`. Choose it in the design lab (`/design-lab` on the preview), then set it here |
| `VITE_DESIGN_LAB` | optional: `true` keeps the design lab and picker on after go-live (private previews only) |
| `VITE_SITE_LIVE` | leave **unset** until step 6 |
| `LAUNCH_STRICT` | leave unset until step 6 |

## 4. Content

Replace sample copy in `src/data/*.ts` (delete each `SAMPLE` header comment once approved), set your own Spline scene in `src/config.ts`, add team photo and bio, social links if any, and switch on proof sections only when real content exists. Have counsel review the privacy, terms and cookies pages. Get written clearance before naming any telecom partner.

## 5. Preview in private

Deploy with `VITE_SITE_LIVE` unset. Every page carries `noindex` and `robots.txt` disallows everything, so the live URL can be reviewed safely. Open `/design-lab`, compare the four concepts in both themes and settle on one (set `VITE_DESIGN`). Check the contact, quote and newsletter forms end to end, the headers (`docs/cloudflare-headers.md`, including the theme-script hash), and the Lighthouse workflow.

## 6. Go live

1. Set the repository variables `LAUNCH_STRICT=true` and `VITE_SITE_LIVE=true`.
2. Push or re-run the **Deploy** workflow. With `LAUNCH_STRICT` on, it refuses to deploy while any blocker is open.
3. Submit `sitemap.xml` in Google Search Console and Bing Webmaster Tools.

## 7. Windows installers

Tag a release (`git tag v1.0.0 && git push --tags`). `desktop-win-release.yml` tests and builds both installers (web-based and standalone) and attaches them to the GitHub Release with `SHA256SUMS.txt`. Paste each SHA-256 and URL into `src/data/downloads.ts`, set `available: true`, redeploy. The installers are unsigned: decide on a code-signing certificate to avoid SmartScreen warnings. They have been built and tested here, but never run on Windows, so do the clean-machine checks in `docs/RELEASE-CHECKLIST.md` section B before announcing.
