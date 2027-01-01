# Client reviews

Clients write their own reviews through a personal link. Nothing is shown on the site until an administrator approves it in the console, and the console cannot edit review wording.

## How it works

1. **Console > Reviews > Ask for reviews.** Choose Companies or Individuals, type one name per line (up to 20 at a time) and press Create. Each name gets a single-use link that expires after 60 days.
2. **Send each client their link.** Use "Copy message" for a ready-to-send note that includes the link.
3. **The client opens the link**, picks a star rating, writes their review, ticks the publishing consent box and sends it. A Turnstile check, a hidden honeypot field, a fill-time check and a per-visitor rate limit protect the form.
4. **You get an email** (to the forms address) that a review is waiting. It contains only the invite name and the star rating.
5. **Console > Reviews > Reviews.** Read it, optionally add where else the client posted it (LinkedIn, Facebook, a job board) and press Approve. It is live within about a minute. Reject, Take down and Delete are there too.

## Switches (Console > Overview or Reviews)

- **Show the reviews page:** off hides every review and link on `/reviews`, and the rating tab.
- **Show the small ratings tab:** off hides only the edge tab. The tab also stays hidden until at least one review is approved, so a new site never shows "0 reviews".
- These switches and the platform links save immediately. They are not part of the draft and publish flow.

## What is public and what is not

- Public: star rating, review text, the name, role and company the client typed, an optional "also posted on" link you add.
- Never public: invite tokens, IP addresses, anything pending or rejected.
- No `AggregateRating` structured data is added. Search engines treat self-published review markup as a guideline violation.

## Putting it live

The reviews API is part of the Worker, so it needs two deploys:

1. Site: run `GO-LIVE.bat -Only github,deploy` (pushes this code and runs the Pages deploy).
2. Worker: run `FIX-FORM.bat` (it deploys the Worker and sets the mail key). If the mail key is already set and you only want the Worker deploy, run `npx wrangler deploy` inside `workers/contact-form`.

Then open the console, go to Reviews and create the invite links.

## Why there are no seeded reviews

Reviews on this site must be real. Writing positive endorsements in the voice of named companies or people would be fabricated testimonials, however real the relationship is. The invite flow gets the same result honestly: each client writes their own words in about two minutes, and you approve them.
