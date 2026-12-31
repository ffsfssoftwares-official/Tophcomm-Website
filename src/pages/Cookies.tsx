import { Link } from "react-router-dom";
import { LegalLayout } from "@/components/LegalLayout";

export default function Cookies() {
  return (
    <LegalLayout
      title="Cookie notice"
      path="/cookies"
      updated="31 December 2026"
      description="Tophcomm Systems uses no advertising or tracking cookies. This notice explains the limited browser storage the site uses."
    >
      <h2>Summary</h2>
      <p>
        This site does not set advertising, profiling or cross-site tracking cookies, so no consent banner is needed for the essentials. The one optional exception is analytics, described below. We use the minimum storage needed to make the site work.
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
          <strong>Your privacy choices:</strong> if you switch something off under <em>Privacy choices</em> in the footer (counting your visits, or the 3D scene), one small setting called <code>tophcomm-prefs</code> is saved in your browser so your choice is remembered. Nothing is saved while everything is left on.
        </li>
        <li>
          <strong>Booking:</strong> if a Cal.com calendar is used, it loads only after you press <em>Load calendar</em>, and may then set its own cookies. Their policy applies.
        </li>
        <li>
          <strong>3D scene:</strong> the home page scene is loaded from Spline, a third party that sees your IP address when it loads. You can turn it off under <em>Privacy choices</em>.
        </li>
      </ul>

      <h2>Analytics</h2>
      <p>
        We use Cloudflare Web Analytics, which is cookie-less and does not track individuals across sites.
      </p>
      <p>
        If Google Analytics is switched on for this site, it loads <strong>only after you choose &quot;Allow analytics&quot;</strong> and sets analytics cookies for counting visits. It is never loaded if your browser sends a Global Privacy Control or Do Not Track signal. You can change your choice at any time with &quot;Analytics settings&quot; in the footer. See our <Link to="/privacy">privacy policy</Link> for details.
      </p>

      <p>
        We also count visits on our own systems. This uses <strong>no cookies and nothing stored in your browser</strong>, and it is skipped when your browser sends Global Privacy Control or Do Not Track. The AI assistant likewise keeps your conversation only on your screen while the chat is open.
      </p>

      <h2>Your choices</h2>
      <p>Use <strong>Privacy choices</strong> in the footer to stop the counting of your visits or the 3D scene at any time. You can also clear site data and block cookies in your browser settings at any time. The site will continue to work, although some conveniences may reset.</p>
    </LegalLayout>
  );
}
