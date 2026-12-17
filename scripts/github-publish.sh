#!/usr/bin/env bash
# Creates the public GitHub repository, pushes main, turns on GitHub Pages (Actions source) and sets the build variables.
# Run on a machine where `gh auth login` has been done as an owner of the organisation.
#   bash scripts/github-publish.sh            # uses the defaults below
#   OWNER=other-org REPO=other-name bash scripts/github-publish.sh
set -euo pipefail

OWNER="${OWNER:-ffsfssoftwares-official}"
REPO="${REPO:-tophcomm-systems}"
DOMAIN="tophcomm.systems"

gh auth status >/dev/null || { echo "Run: gh auth login"; exit 1; }
if ! gh api "users/${OWNER}" >/dev/null 2>&1; then
  echo "GitHub owner '${OWNER}' was not found. Check the spelling (the hand-off says ffsfssoftwares-official) and re-run with OWNER=<name>."
  exit 1
fi

# Free GitHub Pages needs a PUBLIC repository. Nothing secret is in this repo (secrets live in Cloudflare and GitHub Secrets).
if gh repo view "${OWNER}/${REPO}" >/dev/null 2>&1; then
  git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/${OWNER}/${REPO}.git"
  git push -u origin main
else
  gh repo create "${OWNER}/${REPO}" --public --source=. --remote=origin --push \
    --description "Tophcomm Systems and FS Softwares website"
fi

# Pages: build with the workflow in .github/workflows/deploy.yml
gh api -X POST "repos/${OWNER}/${REPO}/pages" -f build_type=workflow >/dev/null 2>&1 || \
  gh api -X PUT "repos/${OWNER}/${REPO}/pages" -f build_type=workflow >/dev/null
echo "Pages source set to GitHub Actions."

# Public build variables. The deploy workflow already defaults VITE_SITE_LIVE to true.
gh variable set VITE_FORMS_ENDPOINT --repo "${OWNER}/${REPO}" --body "https://forms.${DOMAIN}"
[ -n "${VITE_TURNSTILE_SITE_KEY:-}" ] && gh variable set VITE_TURNSTILE_SITE_KEY --repo "${OWNER}/${REPO}" --body "${VITE_TURNSTILE_SITE_KEY}"
[ -n "${VITE_CAL_LINK:-}" ] && gh variable set VITE_CAL_LINK --repo "${OWNER}/${REPO}" --body "${VITE_CAL_LINK}"
[ -n "${VITE_CF_ANALYTICS_TOKEN:-}" ] && gh variable set VITE_CF_ANALYTICS_TOKEN --repo "${OWNER}/${REPO}" --body "${VITE_CF_ANALYTICS_TOKEN}"

# Custom domain. Run AFTER the DNS records exist (scripts/cloudflare-bootstrap.mjs) or GitHub rejects it.
if [ "${SET_DOMAIN:-0}" = "1" ]; then
  gh api -X PUT "repos/${OWNER}/${REPO}/pages" -f cname="${DOMAIN}" -F https_enforced=true >/dev/null
  echo "Custom domain ${DOMAIN} set."
else
  echo "Next: after DNS is in place, re-run with SET_DOMAIN=1 to attach ${DOMAIN}."
fi

gh workflow run deploy.yml --repo "${OWNER}/${REPO}" >/dev/null 2>&1 || true
echo "Deploy started: https://github.com/${OWNER}/${REPO}/actions"
