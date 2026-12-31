import { Link } from "react-router-dom";
import { LegalLayout } from "@/components/LegalLayout";
import { SITE } from "@/config";

export default function Accessibility() {
  return (
    <LegalLayout
      title="Accessibility statement"
      path="/accessibility"
      updated="31 December 2026"
      description="Our commitment to an accessible website: the WCAG 2.2 AA target, what we do to meet it, known limits and how to tell us about a problem."
    >
      <h2>1. Our commitment</h2>
      <p>
        {SITE.name} wants everyone to be able to read, navigate and use this website, including people who use a keyboard, a screen reader, voice control, magnification or a small screen. We aim to meet the Web Content Accessibility Guidelines, WCAG 2.2, at level AA.
      </p>

      <h2>2. What we do</h2>
      <ul>
        <li><strong>Keyboard:</strong> every page can be used without a mouse. A &ldquo;Skip to main content&rdquo; link is the first stop, focus is always visible, and dialogs keep focus inside them and return it when they close.</li>
        <li><strong>Screen readers:</strong> pages use headings, landmarks, labelled form fields and button names that say what they do. Informative images have a text description, and decorative images are hidden from assistive technology.</li>
        <li><strong>Colour and contrast:</strong> text and controls meet the AA contrast ratios in both the dark and the light theme. Information is never shown by colour alone.</li>
        <li><strong>Motion:</strong> animations are switched off when your device asks for reduced motion.</li>
        <li><strong>Zoom and small screens:</strong> the layout reflows down to a 320 px width and text can be enlarged to 200% without losing content.</li>
        <li><strong>Forms:</strong> every field has a visible label and errors are explained in words next to the field.</li>
        <li><strong>Testing:</strong> we run automated accessibility checks, keyboard checks and phone-width checks on every release, and review key pages by hand.</li>
      </ul>

      <h2>3. Known limits</h2>
      <ul>
        <li><strong>3D scene:</strong> the animated scene on the home page is decorative. It is loaded from a third party, can be switched off under <strong>Privacy choices</strong> in the footer, and a still picture is shown in its place.</li>
        <li><strong>Third-party calendar:</strong> if a Cal.com calendar is used for booking, it is built by Cal.com and may not meet every guideline. The same booking can always be made by sending a message from the <Link to="/contact">contact page</Link>.</li>
        <li><strong>Downloadable files:</strong> some documents we share may not be fully tagged. Ask us for another format.</li>
      </ul>

      <h2>4. Tell us about a problem</h2>
      <p>
        If something on this site is hard to use, please email <a href={`mailto:${SITE.emails.support}`}>{SITE.emails.support}</a> with the page address and what happened. Tell us the browser and assistive technology you use if you can. We reply within 3 business days and aim to fix confirmed problems within 30 days. If you need information in another way, such as a call or a plain-text copy, we will arrange it.
      </p>

      <h2>5. Status</h2>
      <p>
        This statement was prepared on 31 December 2026 from our own testing. It is a statement of intent and current practice, not a certificate from an outside auditor. We update it when the site changes.
      </p>
    </LegalLayout>
  );
}
