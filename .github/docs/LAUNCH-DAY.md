# Launch runbook (target go-live 2026-12-19)

## Connector hub (how every service connects)

`docs/handoff/Tophcomm-Connector-Hub.html` is the companion page: a map of every service, the order to connect them, and for each one what you need, the steps, how to prove it works, what to do if it fails and how to undo it. Open it in a browser. It stores ticks and statuses only in that browser, makes no network requests and refuses anything that looks like a secret.

## One-click way (Windows)

1. Open `docs/handoff/Tophcomm-GoLive-Runbook.html` in a browser. Fill section 0, download `go-live.config.json` and put it next to `GO-LIVE.bat`. Open the accounts in section A (Cloudflare, Zero Trust, API token, Resend).
2. From a Command Prompt in the project folder run `GO-LIVE.bat -Plan` to see every step without changing anything.
3. Double-click `GO-LIVE.bat`. It runs 12 phases (preflight, verify, inputs, github, cloudflare, email, headers, worker, vars, deploy, domain, checks) and resumes where it stopped if you run it again. Secrets are typed into its window and kept in memory only.
4. Do the follow-ups in section C of the runbook (verify the Gmail address, DNSSEC DS record, console sign-in, form tests).

`go-live/go-live.ps1` is the program; `GO-LIVE.bat` carries a copy of it. After editing the .ps1 run `npm run go-live:build`, and `npm test` fails if the two drift apart. The batch file has been structure-tested but not run on a real Windows PC; run `-Plan` first.

The manual steps below are the same sequence by hand.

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
