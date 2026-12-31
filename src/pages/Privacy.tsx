import { Link } from "react-router-dom";
import { LegalLayout } from "@/components/LegalLayout";
import { SITE } from "@/config";

export default function Privacy() {
  return (
    <LegalLayout
      title="Privacy policy"
      path="/privacy"
      updated="31 December 2026"
      description="How Tophcomm Systems and FS Softwares collect, use, store and protect personal data, aligned with the Philippine Data Privacy Act (RA 10173) and GDPR principles."
    >
      <h2>1. Who we are</h2>
      <p>
        This website is operated by {SITE.legalName} (trading as {SITE.name}), with FS Softwares as its products division (together, &ldquo;we&rdquo;). We are based in the {SITE.country}. You can reach us about privacy at{" "}
        <a href={`mailto:${SITE.emails.privacy}`}>{SITE.emails.privacy}</a>.
      </p>

      <h2>2. What we collect</h2>
      <ul>
        <li>
          <strong>Details you send us</strong> through the contact form, quote wizard or newsletter signup: name, email address, company, phone number (optional), your message or project description, timeline, location and budget range.
        </li>
        <li>
          <strong>Technical data</strong> processed by our edge provider to deliver and protect the site: IP address, browser type and request metadata. This is used for security and reliability.
        </li>
        <li>
          <strong>Aggregate analytics</strong> from Cloudflare Web Analytics, which is cookie-less and does not track you across sites.
        </li>
        <li>
          <strong>Optional visit analytics</strong> from Google Analytics, only if it is switched on for this site and you choose &ldquo;Allow analytics&rdquo;. It is never loaded if your browser sends Global Privacy Control or Do Not Track, and you can withdraw consent any time with &ldquo;Privacy choices&rdquo; in the footer.
        </li>
        <li>
          <strong>Our own visit statistics</strong>, counted on our own systems without cookies or any other storage in your browser: the pages you view, how long you stay, how you arrived (for example a search engine or campaign link), your approximate location (country, region and city), the network name of your connection, and your browser, operating system, device type, language and screen size. We do not store your IP address or your raw browser details. They are combined with a secret that changes every day and turned into a one-way code, so we cannot recognise you from one day to the next. We do not record visitors whose browser sends Global Privacy Control or Do Not Track.
        </li>
        <li>
          <strong>If you use the AI assistant</strong>: the messages you type are sent to an AI service to produce a reply and are not stored by us. We keep only counts, such as how many messages were answered. If you choose &ldquo;Talk to a person&rdquo;, we receive the name, email address and message you enter, and the conversation only if you tick the box to include it.
        </li>
        <li>
          <strong>If you book a call</strong>: your name, email address, the topic and any note you type, together with the time you chose. We use them only to arrange the call, keep them until 30 days after it, and our team can see them in our admin console. Nothing else about you is stored with a booking.
        </li>
        <li>
          <strong>If we reply by email</strong>: when you send a contact or quote form or book a call and the email service is switched on, we send you an automatic acknowledgement or booking confirmation (with a calendar file). We keep a one-way hash of your address for 24 hours so you do not get the same acknowledgement twice. If you also tick the optional follow-up box, we keep your email address and first name to send a short series of emails, as described in section 10.
        </li>
      </ul>
      <p>We do not use advertising cookies and we do not sell personal data.</p>

      <h2 id="only-needed">3. Only the data we need</h2>
      <p>Each form asks for what it needs to do its job and nothing more. Fields marked optional can be left empty.</p>
      <ul>
        <li><strong>Contact form:</strong> name, email address, topic and message. Company and phone are optional. A consent box is required.</li>
        <li><strong>Quote wizard:</strong> the services you pick, a project description, timeline and budget range, plus your name and email address. Location, company and phone are optional. A consent box is required.</li>
        <li><strong>Booking a call:</strong> name, email address, the time you choose, and an optional topic and note. A consent box is required.</li>
        <li><strong>Reviews:</strong> name, role, company, your rating and review text, only through a link we send you. A consent box is required.</li>
        <li><strong>Newsletter:</strong> your email address.</li>
        <li><strong>AI assistant:</strong> the messages you type. They are not stored, and we keep only counts.</li>
      </ul>
      <p>We never ask for government ID numbers, payment card details, dates of birth or passwords through this site.</p>

      <h2>4. Why we use it (lawful basis)</h2>
      <ul>
        <li>To respond to your enquiry or prepare a quote (consent and steps at your request before a contract).</li>
        <li>To send newsletter updates, only if you subscribe (consent). You can unsubscribe at any time.</li>
        <li>To send the optional follow-up emails, only if you tick the box on the form (consent). Acknowledgements and booking confirmations answer a request you just made.</li>
        <li>To secure and improve the website (legitimate interests).</li>
      </ul>

      <h2>5. Who we share it with</h2>
      <p>We use a small number of service providers to operate the site. They process data on our behalf under appropriate terms:</p>
      <ul>
        <li>Cloudflare: DNS, network security, form processing (Workers), spam protection (Turnstile) and analytics.</li>
        <li>GitHub: hosting of the static website files. Form submissions do not pass through GitHub.</li>
        <li>Email delivery providers: one forwards form submissions to our inbox, and Resend sends the acknowledgements, booking confirmations and optional follow-up emails to you.</li>
        <li>Cal.com, only if a Cal.com calendar is used and you press &ldquo;Load calendar&rdquo; in the booking dialog. It is never contacted before that.</li>
        <li>Spline, which hosts the 3D scene on the home page. It receives your IP address when the scene loads. You can switch the scene off under &ldquo;Privacy choices&rdquo; in the footer, and then it is never contacted.</li>
        <li>Cloudflare Workers AI (or, if we switch it on, Anthropic) to write the AI assistant's replies. They process the messages you send the assistant for that purpose.</li>
      </ul>
      <p>Some providers operate outside the Philippines, so data may be transferred internationally with appropriate safeguards.</p>

      <h2>6. How long we keep it</h2>
      <p>
        We keep enquiries for as long as needed to respond and for up to 24 months afterwards (booking details: 30 days after the call), unless a client relationship requires longer. Newsletter subscriptions are kept until you unsubscribe. Our own visit statistics are kept for up to 400 days and then deleted automatically. Technical logs are kept by our providers for short, security-related periods.
      </p>

      <h2>7. Your rights</h2>
      <p>
        Under the Philippine Data Privacy Act of 2012 and, where applicable, the GDPR, you may request access to your data, correction, erasure or blocking, objection to processing, data portability and withdrawal of consent. You also have the right to lodge a complaint with the National Privacy Commission of the Philippines or your local authority. Email us to exercise any right.
      </p>

      <h2>8. Security</h2>
      <p>
        We apply technical and organizational measures described on our <Link to="/security">security page</Link>, including encryption in transit, input validation, rate limiting and restricted access. No system is perfectly secure, so please avoid sending sensitive personal information through the forms.
      </p>

      <h2>9. Cookies and your choices</h2>
      <p>
        We do not set tracking cookies. See the <Link to="/cookies">cookie notice</Link> for detail on storage used by the site. Under <strong>Privacy choices</strong> in the footer you can switch off the counting of your visits and the third-party 3D scene at any time, and your browser&apos;s Do Not Track or Global Privacy Control setting is honoured automatically.
      </p>

      <h2>10. Children</h2>
      <p>This website is for business audiences and is not directed at children.</p>

      <h2 id="follow-ups">11. Follow-up emails</h2>
      <p>
        The follow-up series is optional and off unless you tick the box. It is a short run of useful emails over about two weeks: a checklist, a guide and an invitation to talk. Every email has an unsubscribe link, and you can also reply and ask us to stop. We keep your email address and first name only until the series finishes, you unsubscribe, three sends fail, or 120 days pass, whichever is first, and then delete them. After you unsubscribe we keep a one-way hash of your address, not the address itself, so you are not signed up again by mistake. We never sell or share this list.
      </p>

      <h2>12. Changes</h2>
      <p>We will update this page when our practices change and revise the date above.</p>
    </LegalLayout>
  );
}
