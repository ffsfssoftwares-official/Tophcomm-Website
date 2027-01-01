# Booking calendar ("Book a call")

Built by FS Softwares for Tophcomm Systems. It needs no Cal.com account, no key and no extra service. It runs inside the forms Worker you already have.

## How it works for a visitor

1. They press **Book a call** anywhere on the site and see free days and times, in their own time zone.
2. They pick a time, type name, email, topic and an optional note, and press **Book this time**.
3. They see a confirmation with a reference, and can add the call to their calendar (.ics file or Google Calendar).
4. You get an email at once. **Reply to it** to send the meeting link. The reply goes straight to the visitor.

The visitor does not get an automatic email, because the free Cloudflare mail route can only send to your own verified inbox. The confirmation page and your reply cover this. If you add a Resend key later it can be extended.

## How you control it (Console > Bookings)

- On/off switch (off shows the email option instead).
- Days of the week, first and last call time, length of a call (15 to 120 minutes), gap between calls, notice needed (0 to 168 hours), how far ahead (1 to 60 days) and the most calls in a day.
- Upcoming bookings with name, email, topic and note. **Cancel booking** frees the time at once. Email the visitor to tell them.
- All changes apply immediately, with no publish step.

Your calendar runs on Philippine time (UTC+8, no daylight saving). Visitors see their own time.

## If you also have a Cal.com link

A Cal.com link under Console > Integrations takes priority and its calendar is shown instead. Clear the link to use the built-in one.

## Protection

Cloudflare Turnstile spam check, a hidden trap field, a three-second minimum fill time, four bookings an hour per visitor, and requests from other websites are refused. A time can only be booked once, even if two people press at the same moment (the second is told it was just taken).

## Data

Name, email, topic and note are kept until 30 days after the call, then Cloudflare deletes them automatically. The Privacy page says so.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Book a call shows the email option | Booking is off (Console > Bookings) or the Worker is old: run `SETUP-ALL.bat`. |
| "There are no free times" | Check the days, hours and notice period in Console > Bookings. |
| Bookings arrive but no email | Check the form mail works (`FIX-FORM.bat`). Bookings are still saved and listed in the console. |
| Visitor says the time was taken | Expected when two people choose the same time. They see the remaining times. |

## Not verified here

The calendar was tested against local fakes (33 Worker checks, 26 browser checks). The first real booking on the live site is the live proof.
