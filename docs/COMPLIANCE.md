# Privacy, consent and accessibility: what is in place

Prepared by Fritz F. Suarez, CLSSMBB, CPM, CLMP, CLSCM, CISSP, PMP | FS Softwares | Tophcomm Systems

Reviewed against the live site build of 31 December 2026. The legal pages are working drafts you accepted as they are. They are not legal advice, and a lawyer should confirm them before you rely on them in a dispute.

| # | Item | Status | Where it lives |
|---|---|---|---|
| 1 | Privacy policy | Already there, extended | `/privacy`. Now 12 sections, with "Only the data we need" and third parties named |
| 2 | Terms of service | Already there, extended | `/terms`. Links to the refund policy and accessibility statement |
| 3 | Cookie policy | Already there, extended | `/cookies`. Lists the one small setting kept if a visitor opts out, Spline and Cal.com |
| 4 | Cookie banner | Already there | Appears only when Google Analytics is configured. Without it the site sets no cookies, so none is needed. Footer: "Analytics settings" |
| 5 | Refund policy | **Added** | `/refunds`. Deposits, milestones, subscriptions, mistaken charges. **The terms are conservative defaults. Confirm them against how you really bill.** |
| 6 | Form consent | Already there, **booking added** | Contact, quote, review and now booking forms need a ticked consent box. The newsletter notice links to the privacy policy. The Worker refuses an explicit "no" |
| 7 | Only needed data | **Added** | Privacy section 3 lists what each form asks for and what is never asked |
| 8 | Analytics opt-out | **Added** | Footer > **Privacy choices**. Honoured immediately, remembered in the browser, and Do Not Track / Global Privacy Control are respected automatically |
| 9 | Third-party embeds | **Added** | Spline (3D scene) can be switched off and is then never contacted. Cal.com loads only after "Load calendar". Turnstile is needed to protect forms and is disclosed |
| 10 | Accessibility | **Added** | `/accessibility`: WCAG 2.2 AA target, measures, known limits, how to report a problem. It is a statement of intent from our own testing, not an outside audit |
| 11 | Alt text | Already there | Descriptive alts on content images, empty alts on decoration. Checked on 13 pages |
| 12 | Colour contrast | Already there | Automated AA checks in dark and light on every release, now including the new pages |
| 13 | Keyboard navigation | Already there, **now tested** | Skip link, visible focus, dialogs trap focus and return it. Tab walks on 4 pages are tested |
| 14 | Clear button labels | Already there, **now tested** | Every button and link has a name and none is a vague "click here" |

## How to change things

- **Wording of the legal pages:** edit `src/pages/Privacy.tsx`, `Terms.tsx`, `Cookies.tsx`, `Refunds.tsx`, `Accessibility.tsx`, then publish. Update the "Last updated" date in each.
- **Which options a visitor can switch off:** `src/components/PrivacyChoices.tsx`.
- **Booking consent:** `src/components/BookingScheduler.tsx` and `bookSchema` in `workers/contact-form/src/booking.ts`.

## What is stored in a visitor's browser

Nothing, unless the visitor opts out of something. Then one setting, `tophcomm-prefs`, records the choice. Our own visit counting uses no cookies and no browser storage at all.

## Tested by `npm test`

`qa/compliance.cjs` (71 checks): the pages and their dates, footer links, sitemap, the Privacy choices dialog with focus trap and return, opt-out stopping visit counting (including after a reload and with Do Not Track), the 3D scene switch, the Cal.com gate on a second build that has a Cal link, keyboard walks, alt text and button names on 13 pages, contrast in both themes and 360 px phone width.

## Not covered

- Legal review by counsel, and any registration with the National Privacy Commission your business may need.
- An independent accessibility audit.
- Cookie consent for Google Analytics is built in, but the site ships with it switched off.
