# Email setup (tophcomm.systems)

Mail to every address below is forwarded by Cloudflare Email Routing to **ffs.fssoftwares@gmail.com**. Routing is free and receive-only.

| Address | Use |
|---|---|
| hello@ | General enquiries (also the Worker's reply-to) |
| sales@ | Quotes. The contact and quote forms deliver here |
| support@ | Support |
| security@ | Vulnerability reports (security.txt) |
| privacy@ | Privacy requests |
| fritz@ | Fritz F. Suarez |
| firenze@ | Firenze |
| discovery@ | Discovery-call bookings |
| reserved1@ ... reserved5@ | Five spare addresses. Rename a rule in Cloudflare when you give one a purpose |

`npm run cloudflare:bootstrap` creates all 13 rules. By hand: Cloudflare > Email > Email Routing > Routing rules > Create address.

## Two things you must do

1. **Verify the Gmail address.** Cloudflare emails a link to ffs.fssoftwares@gmail.com. Until it is clicked, nothing is forwarded.
2. **Pick a sender for the forms.** Receiving is free; sending is not part of Email Routing. The form Worker sends through **Resend** (free tier): create an account, add and verify `tophcomm.systems` (it gives you DKIM and SPF records), make an API key, then `npx wrangler secret put RESEND_API_KEY`. Without it the forms cannot email you.

## Avoiding duplicates

`MAIL_TO` in `workers/contact-form/wrangler.toml` is `sales@tophcomm.systems`, which Routing forwards to Gmail. To receive the form mail directly as well, add the Gmail address to `MAIL_TO` (comma-separated). Listing both `sales@` and the Gmail address delivers two copies.

## Replying as an address

Gmail can send as an alias: Gmail > Settings > Accounts > "Send mail as" > add `sales@tophcomm.systems`, and use Resend's SMTP (smtp.resend.com, port 465, user `resend`, password = an API key). This is optional.

## Authentication records

Cloudflare adds MX and the Routing SPF. Add Resend's DKIM, then a DMARC record, for example `_dmarc` TXT `v=DMARC1; p=quarantine; rua=mailto:security@tophcomm.systems`. Start with `p=none` for two weeks if you want to watch reports first.
