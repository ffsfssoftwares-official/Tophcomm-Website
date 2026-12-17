# Launch runbook (target go-live 2026-12-19)

The site goes live with the sample copy and the template 3D scene, by your decision. Everything is editable afterwards in the console (docs/CONSOLE.md).

## 1. Publish the code (about 5 minutes)

```
gh auth login                       # as an owner of the GitHub organisation
bash scripts/github-publish.sh      # creates ffsfssoftwares-official/tophcomm-systems, pushes, enables Pages, sets variables
```
If it says the owner was not found, check the spelling and run `OWNER=<name> bash scripts/github-publish.sh`.
The deploy workflow builds with `VITE_SITE_LIVE` defaulting to **true**, so the site is indexable as soon as it deploys. To hold it back, set the Actions variable `VITE_SITE_LIVE` to `false`.

## 2. Cloudflare (docs/CLOUDFLARE-SETUP.md)

Account, nameservers, `npm run cloudflare:bootstrap`, secrets, Worker deploy, security-header rule.

## 3. Attach the domain

After DNS exists: `SET_DOMAIN=1 bash scripts/github-publish.sh` (or Settings > Pages > Custom domain `tophcomm.systems`, Enforce HTTPS).

## 4. Check

* https://tophcomm.systems loads over HTTPS, Facet dark by default, theme toggle works.
* Send the contact form and the quote wizard: mail arrives (needs Resend, docs/EMAIL.md).
* `/console` asks for Cloudflare Access; sign in; change the tagline of a service; Save; Preview; Publish; reload the public site.
* View source: one canonical per page, security.txt at /.well-known/security.txt.
* `curl -sI https://tophcomm.systems | grep -i content-security-policy` shows the policy.
* Run Lighthouse on the live URL (the "Lighthouse" workflow does this).

## 5. After launch

* Console > Partners: add names and photos, then switch to "The partners listed below".
* Console > Integrations: Turnstile key, Cal.com link, analytics.
* Windows installers: when content is final, tag a release (`git tag v1.0.0 && git push --tags`). The Windows build workflow attaches both installers. Code signing is still undecided, so Windows shows a SmartScreen warning.
* Renew `public/.well-known/security.txt` before 2027-12-15.
