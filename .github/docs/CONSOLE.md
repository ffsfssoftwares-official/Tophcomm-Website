# Console (editing the site without a rebuild)

Everything marked editable in the hand-off is changed in the console at **https://tophcomm.systems/console**. Changes go to a draft, you preview them, then publish. Visitors see a published change within about a minute. The last 20 versions are kept and any can be restored.

Tips: Ctrl+S (Cmd+S on Mac) saves the draft. Publish lists what changed before it asks you to confirm. The content list has a search box.

## What you can change

| Module | Controls |
|---|---|
| Design studio | Design concept (Facet Glass, Sentinel Green, Navy and Gold, Ink and Paper), default theme (dark, light or the visitor's device), corner style, cursor glow, the home 3D scene link. A visitor's own theme choice always wins. |
| Content | Show or hide, and reword, every service, product, solution, insight and team member. Add team members and photos. A blank field keeps the original wording. |
| Partners | "To be announced" tiles until you switch to "The partners listed below". Each partner has a name, link, caption and an uploaded logo or photo. |
| Site and contact | A site-wide notice bar (message, optional link, style, dismissible), legal name, registration number, phone, address, the five public email addresses, seven social links. |
| Integrations | Turnstile site key, Cal.com link, Cloudflare Web Analytics token, Google Analytics 4 id. |
| Media library | Upload, view and delete logos and photos (PNG, JPEG, WebP, 1.5 MB each, 60 in all). |
| Versions | Publish history and restore, a recent-activity log (who saved, published, restored or uploaded, and when), and a settings backup: download the draft as a JSON file or import one. Imports are validated and only reach visitors after you publish. |

Not editable in the console yet (code change): typefaces, page layouts, new colour palettes, adding new pages.

## How it is secured

* The console page is only a screen. The data lives behind **Cloudflare Access** on `forms.tophcomm.systems/api/admin`. Nothing is returned without a valid Access sign-in.
* The Worker checks the Access token itself (RS256 signature, issuer, audience, expiry) and an **administrator email list**. If Access is not configured it refuses everything (it fails closed).
* Changes need the site's own origin and a custom header, so another website cannot make your browser change settings.
* Every value is validated on save and again when the site reads it: text is shown as plain text, links must be https, the 3D scene must be a Spline link, ids must match fixed patterns. Anything else is dropped and listed on the Overview.
* Uploads are checked by their real file content, not the file name. SVG is refused. Images are served in a sandbox.
* Only public values belong here. Secret keys (Turnstile secret, mail API key, IP salt) stay in Cloudflare.

## One-time setup

Done by `npm run cloudflare:bootstrap` (see docs/CLOUDFLARE-SETUP.md). By hand:

1. Cloudflare dashboard > Zero Trust: choose a team name (free plan).
2. Access > Applications > Add > Self-hosted. Application domain `forms.tophcomm.systems`, path `api/admin`. Policy: Allow, emails `ffs.fssoftwares@gmail.com` and `fritz@tophcomm.systems`. Turn on "Bypass options preflight requests".
3. Copy the application's **Audience (AUD) tag** and your team domain (`<team>.cloudflareaccess.com`).
4. Put them in `workers/contact-form/wrangler.toml` as `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, and set `ADMIN_EMAILS`. Deploy the Worker: `cd workers/contact-form && npx wrangler deploy`.
5. Create the KV namespace if the bootstrap did not: `npx wrangler kv namespace create FORMS_KV`, paste the id into `wrangler.toml`.
6. Open `/console`, sign in, change something, Save draft, Preview draft, Publish.

The Access application must cover **only** `/api/admin`. `/api/config`, `/api/media/*` and `/submit` stay public, because the website reads them.

## Limits

* The first visit from a new browser shows the built-in design for a moment if the console design differs; later visits are instant (the last config is cached on the device).
* Cloudflare KV is eventually consistent worldwide, so a publish can take up to about a minute to reach every region.
