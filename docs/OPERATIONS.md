# Operating the site after launch

## Everyday changes (no developer needed)

Use the console at `/console`: wording, hiding or showing items, team photos, partners, contact details, social links, the site notice, integrations and the design. Draft, preview, publish. Every publish can be undone from Versions. See `CONSOLE.md`.

## What needs a code change

Typefaces, page layouts, new colour palettes and new pages. Push to `main`; the Deploy workflow tests, builds, security-checks and publishes. If it fails, nothing is published and the previous site stays up.

## Routine

| When | Task |
|---|---|
| Weekly | Merge Dependabot pull requests that pass the checks. Read the CodeQL tab for new alerts. |
| Monthly | Cloudflare > Analytics: look for traffic or error spikes. Review Email Routing for bounces. Console > Versions > Recent activity: every entry should be one you recognise. |
| Quarterly | Rotate `RESEND_API_KEY` and `IP_HASH_SALT` (`npx wrangler secret put ...`, then `npx wrangler deploy`). Re-run Lighthouse (the workflow does it). Check the SPF, DKIM and DMARC records still pass at mail-tester.com. |
| By 2027-12-15 | Renew `public/.well-known/security.txt` (the Expires line). The build's security check fails once it has expired. |
| Yearly | Renew the domain at Namecheap. Review the Access administrator list (Zero Trust > Access > Applications). |

## If something goes wrong

**The site looks wrong after a console publish.** Console > Versions > Restore the previous version. Live in about a minute.

**The console is unreachable.** The public site keeps working with the last published settings (and its own built-in content). Check Cloudflare Zero Trust > Logs > Access for a denied sign-in, and that your email is in `ADMIN_EMAILS`.

**A bad deploy.** GitHub > Actions > the last good run > Re-run jobs, or revert the commit on `main`.

**You suspect an admin account is compromised.**
1. Zero Trust > Access > Applications > the console app: remove the email, and use "Revoke existing sessions".
2. Rotate `ACCESS_AUD` by recreating the Access application, update `wrangler.toml`, deploy the Worker.
3. Console (as a fresh admin) > Versions > Recent activity: find what changed and restore the last good version.
4. Rotate `RESEND_API_KEY` and `IP_HASH_SALT`.

**A secret was committed to the repository.** Treat it as public: rotate it first, then remove it from history. Only public identifiers (Turnstile site key, Cal link, analytics ids) may ever be committed.

**A vulnerability report arrives at security@.** Acknowledge within 3 working days (the policy in `.github/SECURITY.md`). Fix, deploy, then reply.

**Spam through the forms.** Cloudflare > Security > WAF: add a rate-limiting rule on `forms.tophcomm.systems/submit`. Lower `RATE_LIMIT_PER_HOUR` in `wrangler.toml` and redeploy the Worker.

## Backups

* The site and its history: the GitHub repository.
* Console settings: Console > Versions > Download settings, after each big change.
* Images: keep the originals; the media library is not a backup.
* The Worker's data lives in one KV namespace (`FORMS_KV`). It holds settings, the activity log, images and rate-limit counters. Nothing else.

## Who can do what

| Person | Can |
|---|---|
| Console administrators (`ADMIN_EMAILS`) | Change everything the console offers, publish, restore. |
| GitHub organisation owners | Change code, secrets and variables, deploy. |
| Cloudflare account owners | DNS, email routing, Access, the Worker, headers. |
Keep each list to the people who need it, and review it every quarter.

## Static page shells

The build writes a real HTML file for every public route (`dist/about/index.html`, `dist/products/fs-erp/index.html` and so on), so GitHub Pages answers deep links with HTTP 200 and each page carries its own title, description and canonical. Unknown paths and `/console` still get the 404 fallback status, which is fine because they are not indexed.

When you add a page or change a page's title or description, update `src/lib/route-meta.ts` and `public/sitemap.xml`. `npm test` fails if a shell and the rendered page disagree.

## How the form mail is sent

Contact, quote, newsletter and review notifications are sent by the Worker through **Cloudflare Email Routing** (the `MAIL` send_email binding in `workers/contact-form/wrangler.toml`). There is no third-party account or API key.

- It delivers to `NOTIFY_TO` (the verified Gmail inbox). Email Routing can only deliver to addresses listed under Cloudflare Dashboard > Email > Email Routing > Destination addresses.
- The sender shows as `forms@tophcomm.systems`; the customer's address is set as Reply-To, so replying in Gmail answers them.
- Resend is an optional fallback and is used only if `RESEND_API_KEY` is set on the Worker.
- If a send fails, the page shows a short code (for example `mail_unverified_inbox`). `FIX-FORM.bat` explains each code.

## AI employee and analytics

Weekly: open Console > Insights, clear anything odd, and check the hand-overs arrived by email. Monthly: ask Toph five real questions, and edit the extra knowledge or prompt in Console > AI employee if an answer is off. If the assistant misbehaves, switch it off in the console first, then investigate. Details and limits are in `docs/AI-AND-ANALYTICS.md`.

## Booking calendar

Weekly: open Console > Bookings, reply to each new booking with the meeting link, and cancel any you cannot take. If you travel or are unavailable, untick the days or switch bookings off. Details are in `docs/BOOKING.md`.

## Auto-replies, follow-ups and search

Follow-up emails, the instant reply and booking confirmations are managed in Console > Follow-ups. Search targets, tagged links and the search-engine ping are in Console > Growth. Setup and limits: `docs/FOLLOW-UPS.md`. Weekly routine: `docs/SEO-PLAYBOOK.md`. Social inbox replies: `docs/SOCIAL-REPLIES.md`. Run `GROWTH-SETUP.bat` to deploy; it puts the Worker live before the site.
