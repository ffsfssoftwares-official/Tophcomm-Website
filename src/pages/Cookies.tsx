import { Link } from "react-router-dom";
import { LegalLayout } from "@/components/LegalLayout";

export default function Cookies() {
  return (
    <LegalLayout
      title="Cookie notice"
      path="/cookies"
      updated="15 December 2026"
      description="Tophcomm Systems uses no advertising or tracking cookies. This notice explains the limited browser storage the site uses."
    >
      <h2>Summary</h2>
      <p>
        This site does not set advertising, profiling or cross-site tracking cookies, so no cookie consent banner is required. We use the minimum storage needed to make the site work.
      </p>

      <h2>What may be stored in your browser</h2>
      <ul>
        <li>
          <strong>Session storage (quote wizard):</strong> if you use the quote wizard, non-personal progress (selected interests, project description, timeline, budget range) is kept in your browser session so you do not lose it by accident. It is removed when you submit or close the tab. Your name, email and phone are never stored this way.
        </li>
        <li>
          <strong>Service worker cache:</strong> an optional offline cache of the site&apos;s own files that makes repeat visits faster and lets you install the site as an app.
        </li>
        <li>
          <strong>Spam protection:</strong> Cloudflare Turnstile may set strictly necessary, short-lived data to distinguish people from bots when you use a form.
        </li>
        <li>
          <strong>Booking:</strong> if you open the booking dialog, Cal.com loads and may set its own cookies. Their policy applies.
        </li>
      </ul>

      <h2>Analytics</h2>
      <p>
        We use Cloudflare Web Analytics, which is cookie-less and does not track individuals across sites. See our <Link to="/privacy">privacy policy</Link> for details.
      </p>

      <h2>Your choices</h2>
      <p>You can clear site data and block cookies in your browser settings at any time. The site will continue to work, although some conveniences may reset.</p>
    </LegalLayout>
  );
}
