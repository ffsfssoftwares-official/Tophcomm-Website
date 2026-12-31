# Auto-replies and follow-up emails

Prepared by Fritz F. Suarez, CLSSMBB, CPM, CLMP, CLSCM, CISSP, PMP | FS Softwares | Tophcomm Systems

## What it does

| Message | When it is sent | Who gets it | Default |
|---|---|---|---|
| Instant reply | Right after a contact or quote form is sent | The person who filled the form | On (but nothing sends until the Resend key is set) |
| Booking confirmation | Right after a call is booked, with a calendar file attached | The person who booked | On |
| Follow-up sequence | 4 short emails, on day 2, 5, 9 and 14 | Only people who tick the box "Optional: also send me a few useful emails" | **Off** until you switch it on |

Every follow-up email carries an unsubscribe link and the one-click unsubscribe header. A person who unsubscribes is never emailed again by the sequence. Ticking the box again later is their choice and clears that.

## Reply rules: set the auto-reply for any time

The opening hours and away notices set here also choose the **closed wording of the chat's guided questions** (Console > AI employee > Guided questions), so the website chat and the email reply never disagree about whether you are open.

Console > Follow-ups > **Reply rules** lets you choose different wording for the instant reply and change it whenever you like. There is no publish step: Save and the next enquiry uses it.

| Rule | Use it for | You set |
|---|---|---|
| Away notice | A holiday, travel or a busy week | The date and time you are away from and back at |
| After-hours reply | Nights, weekends and days off | The working days, opening time and closing time. The rule is used outside them |
| Topic reply | One kind of enquiry, for example security | Words to look for in the form's topic, separated by commas |

- **Which rule wins:** the first one in the list that matches. If none matches, the standard instant reply is used. Use Move up and Move down to change the order.
- **Placeholders:** `{{backOn}}` is the return time of an away notice, and `{{nextOpen}}` the next opening time for an after-hours reply. Both show Philippine time.
- **Time zone:** everything is Philippine time (UTC+8, no daylight saving), whatever time zone the browser is in.
- **Right now:** the panel shows which wording a new enquiry would get at this moment, from your last saved settings.
- **Test:** save first, then press Send me a test on any rule. It goes only to your own address, with sample times filled in.
- **Ended notices:** an away notice whose return time has passed is no longer used. The panel tells you, and you can change the dates to reuse it or remove it.
- **Topics on the form:** General enquiry, Services, Products & demo, Partnerships, Support, Security report. For the quote wizard the word "quote" matches.
- **Limits:** up to 10 rules. Rules only choose the wording: the main switch and the Instant reply switch still decide whether anything is sent. A visitor still gets at most one automatic reply per address per day.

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
