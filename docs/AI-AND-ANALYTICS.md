# AI employee ("Toph") and visit analytics

Built by FS Softwares for Tophcomm Systems. Everything here is switched on or off, and edited, in the console at `/console` (tabs **Insights** and **AI employee**). Nothing here needs a paid plan or a key.

## What it is

- **Toph** is a chat assistant on every public page. It answers from the real services, products and solutions pages, asks what the visitor needs, and offers to hand the conversation to a person. It never states a price, a client, a partner name or a guarantee that the site does not already say.
- **Insights** counts visits without cookies and without storing anyone's IP address.

## Turn it on (once)

**Easiest: double-click `SETUP-ALL.bat`.** It does everything below in one run (tools check, Worker with database and AI, GitHub push, site deploy, an end-to-end test of Toph, and the live checks). You click Allow once in the Wrangler browser tab. The steps below are the same thing done by hand.

1. Double-click `ADD-AI-ANALYTICS.bat` in the project folder. It signs in to Wrangler (click Allow in the browser within two minutes), creates the D1 database `tophcomm-analytics`, applies the table, adds the AI binding and a daily cleanup schedule to `wrangler.toml`, deploys the Worker and waits for `/health` to report `chat` and `analytics`.
2. Run `GO-LIVE.bat -Only github,deploy` so the new site build (chat button, tracker, console tabs) goes live.
3. Open `/console`, then **AI employee**: check the status shows Ready, press Test, then switch it on.

## The 15 details captured

1. Pages viewed (path only, no query string, no tokens).
2. Unique visitors per day.
3. Sessions (a new one after 30 minutes idle).
4. Active time on page.
5. Traffic channel and referring site.
6. Campaign (utm source, medium, campaign).
7. Country.
8. Region and city (approximate, from Cloudflare).
9. Network or organisation (from Cloudflare, no IP).
10. Device type.
11. Browser.
12. Operating system.
13. Language.
14. Screen size (bucketed).
15. Engagement: scroll depth, entry and exit pages, and actions (form sent, booking opened, search, email or phone click, downloads, outbound links, missing pages, chat opened, chat message, chat hand-over).

The Insights tab also shows visitors live now.

## Privacy by design

- No cookies, no local storage ids, no consent banner needed for this counting.
- A visitor is a daily hash of IP and browser with a secret salt (`IP_HASH_SALT`). It changes every day, so the same person on two days counts as two visitors. The raw IP and browser string are never stored.
- Visits are not recorded when the browser sends Do Not Track or Global Privacy Control, for bots, for the console, or from other websites.
- Data is kept for up to 400 days, then a daily job deletes it.
- Chat transcripts are not stored. Only counts are. The conversation is mailed to you only if the visitor ticks "Include this conversation" on the hand-over form.
- The Privacy and Cookies pages already describe this. Have counsel review them when you can.

## Limits that protect your free tier

Per session 40 messages, per visitor 30 an hour, site-wide 400 a day (all editable in the console, with hard maximums), 20 chats opened an hour, 3 hand-overs an hour. Messages are capped at 600 characters.

## Hardening against floods

- Visit tracking has a daily budget of 12,000 events (about 48,000 of the 100,000 free database writes a day). Beyond it, new visit events are dropped silently, so a flood of fake visits cannot use up the quota that the chat limits depend on. Chat is not affected. Raise or lower it with the Worker variable `ANALYTICS_DAILY_CAP` (1,000 to 50,000).
- Chat hand-over emails are capped at 25 a day for the whole site, on top of 3 an hour per visitor, so a bot cannot fill your inbox.
- Requests from any other website are refused. Everything else in the console stays behind Cloudflare Access.
- The Worker keeps a safety copy `wrangler.toml.bak` before it patches `wrangler.toml`.

## Which model answers

- Default: Cloudflare Workers AI `@cf/meta/llama-3.1-8b-instruct-fast` (free allowance, no key). The older model is the fallback and Cloudflare lists it as deprecated, so it may stop working. If Toph says it is unavailable, set another model name in the console (Model field) from Cloudflare's current Workers AI model list.
- Optional upgrade for better answers: `cd workers/contact-form` then `npx wrangler secret put ANTHROPIC_API_KEY` and paste the key at the prompt. Toph then uses Claude first and falls back to Workers AI. Usage is billed to your Anthropic account.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| No chat button | Console switch is off, or the Worker is not set up. Open `/health` on the forms host: `chat` must be true. Re-run `ADD-AI-ANALYTICS.bat`. |
| Insights says not set up | The D1 database is not bound. Run `ADD-AI-ANALYTICS.bat`. |
| "Assistant unavailable" | The model name was retired or the daily free allowance is spent. Change the model in the console or wait for the daily reset. |
| Counts look low | Visitors with Do Not Track or Global Privacy Control are not counted, and each day's visitors are counted separately. |
| `d1 create` fails | Check the Cloudflare account has D1 enabled (free). Run the launcher again, it reuses an existing database. |

## Toph's face and the guided questions

**The avatar.** A small 3D robot head sits on the "Ask Toph" button, in the chat header and large on the welcome screen. It floats, blinks, turns its head and eyes toward the pointer or a finger, scans while Toph is thinking and moves its mouth while Toph answers. It is built from CSS, so it adds no download. With "reduce motion" on a device it is shown still. Screen readers skip it.

**The guided questions.** Console > AI employee > **Guided questions** edits the buttons Toph shows first. Each question has up to 6 buttons (8 questions in all). A button can:
- show a ready answer (page paths such as `/services` become links);
- show a different answer when you are closed, using the same away notice and after-hours rule as Follow-ups. Write `{{nextOpen}}` for the next opening time or `{{backOn}}` for the end of an away notice;
- jump to another question;
- hand the visitor to the team: it opens the message form in the chat and a link to the contact form with the **topic already chosen**.

That topic is one of the form's six topics, the same ones the **Topic reply** rules in Follow-ups match on, so what the visitor reads in the chat and the email they get afterwards agree. Changes appear on the site within a minute. Button presses never reach the AI and are never counted as AI answers. If the questions are off or the Worker cannot be reached, Toph shows its normal starter questions.

Limits enforced on the server: 8 questions, 6 buttons each, 200 characters for a question, 60 for a button label, 700 for an answer. Control characters are stripped and text is never rendered as HTML.

## Not verified here

The launcher, the D1 and Workers AI calls and the Wrangler menus were tested only against local fakes and by structure. The first real chat and the first real visit are the live proof.
