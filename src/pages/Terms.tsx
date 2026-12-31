import { Link } from "react-router-dom";
import { LegalLayout } from "@/components/LegalLayout";
import { SITE } from "@/config";

export default function Terms() {
  return (
    <LegalLayout
      title="Terms of use"
      path="/terms"
      updated="31 December 2026"
      description="Terms governing the use of the Tophcomm Systems and FS Softwares website."
    >
      <h2>1. Acceptance</h2>
      <p>
        By accessing {SITE.domain} you agree to these terms. If you do not agree, please do not use the site. Commercial services and software are provided under separate written agreements.
      </p>

      <h2>2. Use of the site</h2>
      <ul>
        <li>Use the site lawfully and do not attempt to disrupt, probe or gain unauthorized access to it or its infrastructure.</li>
        <li>Do not submit unlawful, harmful or misleading content through our forms.</li>
        <li>Security testing is permitted only as described in our <Link to="/security#disclosure">disclosure policy</Link>.</li>
      </ul>

      <h2>3. Intellectual property</h2>
      <p>
        The site, brands, logos, text, graphics and code are owned by or licensed to {SITE.legalCredit} and protected by applicable law. You may not copy, modify or redistribute them without written permission, except for personal, non-commercial viewing.
      </p>

      <h2>4. Information accuracy</h2>
      <p>
        We work to keep content accurate, but descriptions of services and products are general and may change. Nothing on this site is a binding offer. Specifications, availability and pricing are confirmed in a written proposal or agreement.
      </p>

      <h2>5. Downloads</h2>
      <p>
        Software offered on the <Link to="/downloads">downloads page</Link> is provided under its accompanying licence. Verify checksums before installing. You install and use software at your own risk, subject to the licence and applicable law.
      </p>

      <h2>6. Third-party services</h2>
      <p>The site may embed or link to third-party services such as scheduling. Their terms and privacy practices apply to your use of them.</p>

      <h2>7. Limitation of liability</h2>
      <p>
        To the fullest extent permitted by law, we are not liable for indirect or consequential loss arising from use of this website. Nothing limits liability that cannot be limited by law.
      </p>

      <h2>8. Governing law</h2>
      <p>These terms are governed by the laws of the {SITE.country}, subject to any mandatory consumer protections that apply to you.</p>

      <h2>9. Refunds and accessibility</h2>
      <p>
        Refunds and cancellations are explained in our <Link to="/refunds">refund policy</Link>. Our <Link to="/accessibility">accessibility statement</Link> describes how we make the site usable for everyone.
      </p>

      <h2>10. Contact</h2>
      <p>
        Questions about these terms: <a href={`mailto:${SITE.emails.hello}`}>{SITE.emails.hello}</a>.
      </p>
    </LegalLayout>
  );
}
