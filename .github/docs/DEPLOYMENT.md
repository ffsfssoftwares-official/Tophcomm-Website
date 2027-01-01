# Deployment runbook: GitHub Pages + Cloudflare + tophcomm.systems

Prepared by Fritz F. Suarez, CLSSMBB®, CPM®, CLMP®, CLSCM®, CISSP®, PMP® · FS Softwares

> GitHub Pages on the free plan requires a **public** repository. Keep every secret in
> Cloudflare / GitHub Secrets and never commit `.env` files.

## 0. Accounts you need (all have free plans)

GitHub (org or user, 2FA/passkeys on) · Cloudflare · domain registrar for `tophcomm.systems` ·
Resend (or another email API) · Cal.com · (optional) code-signing certificate for Windows installers.

## 1. Repository

```bash
cd tophcomm-systems
git init
git add .
git commit -m "feat: initial release"
git branch -M main
git remote add origin https://github.com/<OWNER>/tophcomm-systems.git
git push -u origin main
```

Then in the repo → **Settings**:

- **Pages → Source: GitHub Actions**
- **Pages → Custom domain:** `tophcomm.systems` (the `public/CNAME` file already contains it)
- Tick **Enforce HTTPS** once the certificate is issued (can take up to an hour after DNS resolves)
- **Branches → Add rule** for `main`: require a pull request, 1 approval, status checks (`build`), block force pushes
- **Code security:** enable Dependabot alerts + security updates, secret scanning + push protection, private vulnerability reporting
- **Actions → General → Workflow permissions:** *Read repository contents* (the workflows request extra scopes per job)

## 2. Verify the domain at GitHub (prevents subdomain takeover)

GitHub account/org → **Settings → Pages → Add a domain** → copy the TXT record
`_github-pages-challenge-<OWNER>.tophcomm.systems` into Cloudflare DNS → **Verify**.

## 3. DNS at Cloudflare

Add the domain to Cloudflare, then set the registrar nameservers to the two Cloudflare nameservers shown.

| Type | Name | Value | Proxy |
|---|---|---|---|
| A | `@` | 185.199.108.153 | proxied (after GitHub shows the cert) |
| A | `@` | 185.199.109.153 | proxied |
| A | `@` | 185.199.110.153 | proxied |
| A | `@` | 185.199.111.153 | proxied |
| AAAA | `@` | 2606:50c0:8000::153 · 2606:50c0:8001::153 · 2606:50c0:8002::153 · 2606:50c0:8003::153 | proxied |
| CNAME | `www` | `<OWNER>.github.io` | proxied |
| CAA | `@` | `0 issue "letsencrypt.org"` | n/a |
| TXT | `_github-pages-challenge-<OWNER>` | value from step 2 | n/a |

Tip: keep records **DNS only (grey cloud)** until GitHub issues the HTTPS certificate, then switch to **proxied (orange cloud)** and set SSL/TLS to **Full (strict)**.

Then apply everything in [`cloudflare-headers.md`](cloudflare-headers.md).

## 4. Email

Cloudflare → **Email → Email Routing**: create `hello@`, `sales@`, `support@`, `security@` forwarding to your real inbox.
Add the **SPF, DKIM and DMARC** records shown by Email Routing and by Resend. Start DMARC at `p=none`, move to `quarantine` then `reject` after reviewing reports.

## 5. Forms Worker (contact, quote, newsletter)

```bash
cd workers/contact-form
npm install
npx wrangler login
npx wrangler kv namespace create FORMS_KV        # paste the returned id into wrangler.toml
npx wrangler secret put TURNSTILE_SECRET         # Turnstile secret key
npx wrangler secret put RESEND_API_KEY           # Resend API key
npx wrangler secret put IP_HASH_SALT             # any long random string
npx wrangler deploy                              # serves https://forms.tophcomm.systems
```

Create the Turnstile widget: Cloudflare → **Turnstile → Add site** → domain `tophcomm.systems` → mode *Managed*.
Put the **site key** (public) into the repo as a GitHub Actions *variable* or directly in `.env.local` and rebuild:

```
VITE_TURNSTILE_SITE_KEY=<site key>
```

Set `MAIL_FROM` in `wrangler.toml` to an address on a domain you verified in Resend.

Test: `curl https://forms.tophcomm.systems/health` → `{"ok":true}`.

## 6. Public configuration

Build-time public values (safe to expose) can be set as **GitHub → Settings → Secrets and variables → Actions → Variables**
and passed in `deploy.yml` (`env:` on the build step), or committed in `.env.production`:

```
VITE_TURNSTILE_SITE_KEY=...
VITE_FORMS_ENDPOINT=https://forms.tophcomm.systems
VITE_CF_ANALYTICS_TOKEN=...      # Cloudflare → Web Analytics → add site
VITE_CAL_LINK=<your-cal-username>/<event-slug>
```

## 7. Go live

```bash
git push origin main      # triggers .github/workflows/deploy.yml
```

Watch **Actions → Deploy to GitHub Pages**. First deploy takes ~2 minutes.

## 8. Go-live checklist

- [ ] `https://tophcomm.systems` loads; `http://` and `www` redirect to it
- [ ] Deep link `https://tophcomm.systems/products/fs-erp` works after a hard refresh (404.html SPA fallback)
- [ ] securityheaders.com **A/A+**, SSL Labs **A/A+**, Mozilla Observatory **A**
- [ ] Contact, quote and newsletter forms deliver an email and a spam test is blocked
- [ ] Booking dialog loads your Cal.com page
- [ ] `https://tophcomm.systems/.well-known/security.txt` reachable
- [ ] Google Search Console + Bing Webmaster: submit `https://tophcomm.systems/sitemap.xml`
- [ ] Social previews checked (LinkedIn Post Inspector, Facebook Sharing Debugger)
- [ ] Lighthouse mobile + desktop ≥ 95 (Accessibility, Best Practices, SEO)
- [ ] Rollback rehearsed: `git revert <sha> && git push`

## Rollback

GitHub Pages redeploys on every push to `main`. To roll back: `git revert <bad-commit>` and push, or
**Actions → Deploy to GitHub Pages → Re-run** on a previous successful run.
