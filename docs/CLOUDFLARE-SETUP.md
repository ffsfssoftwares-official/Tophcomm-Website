# Cloudflare setup, in order

You need a Cloudflare account (free) and the domain at Namecheap. About 30 minutes, plus waiting for nameservers.

1. **Create the account** at dash.cloudflare.com. Add the site `tophcomm.systems` (Free plan). Cloudflare shows two nameservers.
2. **Namecheap:** Domain List > Manage > Nameservers > Custom DNS > paste the two Cloudflare nameservers. Wait until Cloudflare says "Active" (minutes to hours).
3. **API token:** My Profile > API Tokens > Create Token > Custom, with: Zone Read, Zone Settings Edit, DNS Edit, DNSSEC Edit, Email Routing Rules Edit (zone); Workers KV Storage Edit, Turnstile Edit, Access Apps and Policies Edit, Email Routing Addresses Edit (account). Copy it. Also copy your Account ID (any zone's right sidebar).
4. **Zero Trust:** one.dash.cloudflare.com, pick a team name (free plan, 50 users).
5. **See the plan first:**
   `CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... npm run cloudflare:bootstrap -- --plan`
6. **Apply it:** the same command without `--plan`, add `--write-wrangler` to fill the KV id, team domain and AUD into `workers/contact-form/wrangler.toml`. It sets HTTPS and TLS, the GitHub Pages DNS records, CAA, DNSSEC, the 13 email aliases, the KV namespace, the Turnstile widget and the Access application.
7. **DNSSEC:** the script prints a DS record. Add it at Namecheap (Domain > Advanced DNS > DNSSEC).
8. **Secrets** (never in git; each command prompts for the value):
   ```
   cd workers/contact-form
   npx wrangler secret put TURNSTILE_SECRET     # Turnstile > Tophcomm forms > secret key
   npx wrangler secret put RESEND_API_KEY       # see docs/EMAIL.md
   npx wrangler secret put IP_HASH_SALT         # any long random string
   npx wrangler deploy
   ```
9. **Security headers:** add the Transform Rule from docs/cloudflare-headers.md (GitHub Pages cannot set headers itself).
10. **Verify the Gmail address** Cloudflare emailed (docs/EMAIL.md).
11. Put the Turnstile **site** key (public) into the console (Integrations) or the Actions variable `VITE_TURNSTILE_SITE_KEY`.

The script was written against Cloudflare's published API and tested against a fake only. Run `--plan` first, and if a step errors, do that step in the dashboard; every call is independent.
