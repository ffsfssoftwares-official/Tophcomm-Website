# Auto-replies and follow-up emails

Prepared by Fritz F. Suarez, CLSSMBB, CPM, CLMP, CLSCM, CISSP, PMP | FS Softwares | Tophcomm Systems

## What it does

| Message | When it is sent | Who gets it | Default |
|---|---|---|---|
| Instant reply | Right after a contact or quote form is sent | The person who filled the form | On (but nothing sends until the Resend key is set) |
| Booking confirmation | Right after a call is booked, with a calendar file attached | The person who booked | On |
| Follow-up sequence | 4 short emails, on day 2, 5, 9 and 14 | Only people who tick the box "Optional: also send me a few useful emails" | **Off** until you switch it on |

Every follow-up email carries an unsubscribe link and the one-click unsubscribe header. A person who unsubscribes is never emailed again by the sequence. Ticking the box again later is their choice and clears that.

## Turn it on (about 12 minutes)

1. Unzip the newest package over `C:\tophcomm-systems`.
2. Create a Resend key: resend.com > API Keys > Create API Key > Full access. Copy it with the copy button.
3. Double-click `GROWTH-SETUP.bat`. Click Allow in the Wrangler tab within two minutes. Paste the Resend key once at the hidden prompt (Enter skips it). The run adds the domain to Resend, creates its DNS records, waits for verification, deploys the Worker, then publishes the site.
4. Open `tophcomm.systems/console` > **Follow-ups**. Press **Send me a test** on each message. Read them. Edit the wording. Press Save.
5. Switch **Follow-ups** on.

The Worker must be deployed before the site (the launcher does it in that order). An older Worker rejects the new opt-in field and the forms fail.

## Limits to know

- Resend free plan: 100 emails a day and 3,000 a month. The site stops at 60 sequence emails a day (`SEQ_DAILY_CAP`) and 12 per run (`SEQ_RUN_CAP`) so a rush cannot burn the allowance. Chat hand-over emails are capped separately.
- The sequence job runs once a day at 11:17 Philippine time. Cloudflare's free tier allows about 1,000 database writes a day and 50 outside calls per run, which is why the cap exists.
- A visitor gets at most one instant reply per address in 24 hours.
- Only the first name goes into the wording. Nothing else the visitor typed is inserted.

## Privacy

Addresses are kept only until the series ends, the person unsubscribes, three sends fail, or 120 days pass. After an unsubscribe only a one-way hash is kept, so the person is not emailed again. The Privacy page, section 10, says this in plain words.

## Fixing problems

| You see | Cause | Fix |
|---|---|---|
| Console says follow-ups are not ready | No Resend key, sender or salt on the Worker | Run `GROWTH-SETUP.bat` again and paste the key |
| Test email never arrives | Resend domain not verified yet | Resend dashboard > Domains > Verify; check Spam |
| Resend error 403 about the sender | Domain not verified | Same as above |
| Forms fail after a site deploy | Site deployed before the Worker | Run `GROWTH-SETUP.bat` (Worker first) |
