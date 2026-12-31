import { Link } from "react-router-dom";
import { LegalLayout } from "@/components/LegalLayout";
import { SITE } from "@/config";

export default function Refunds() {
  return (
    <LegalLayout
      title="Refund policy"
      path="/refunds"
      updated="31 December 2026"
      description="How refunds, cancellations and credits work for Tophcomm Systems services and FS Softwares products."
    >
      <h2>1. Summary</h2>
      <p>
        We want every engagement to be fair to both sides. Services are agreed in a written proposal or statement of work, and that document sets the price, the deliverables and the payment terms. This page explains how refunds and cancellations work on top of it. If the two ever differ, the signed proposal wins.
      </p>

      <h2>2. Services and projects</h2>
      <ul>
        <li><strong>Deposits:</strong> a deposit reserves our team and starts the work. It is credited against the final invoice. If you cancel before work starts, we refund the deposit in full, less any third-party costs already paid on your behalf.</li>
        <li><strong>Work already done:</strong> if you cancel after work has started, you pay for the work completed up to the day we receive your notice, and any unused part of a deposit is refunded.</li>
        <li><strong>Milestones:</strong> a payment tied to a milestone we have delivered and you have accepted is not refundable. If a delivered milestone does not meet the agreed scope, tell us in writing and we will correct it at no extra charge. If we cannot, we will agree a fair partial refund with you.</li>
        <li><strong>Advisory sessions and workshops:</strong> you may reschedule once with at least two business days&apos; notice. Cancelling later than that may be charged.</li>
      </ul>

      <h2>3. Software subscriptions and licences</h2>
      <ul>
        <li>You can cancel a subscription at any time. It ends at the close of the period you have paid for, and we do not charge for the next one.</li>
        <li>If you are charged for a period after you cancelled in time, or are charged twice, we refund the extra charge.</li>
        <li>Set-up or implementation work for a product follows section 2.</li>
        <li>A free trial or pilot can be stopped at any time with no charge.</li>
      </ul>

      <h2>4. Mistaken or duplicate charges</h2>
      <p>If we charge you the wrong amount, charge you twice or bill you for something not in your agreement, we refund the difference. Please tell us within 30 days of the invoice date so we can check it quickly.</p>

      <h2>5. How to ask for a refund</h2>
      <p>
        Email <a href={`mailto:${SITE.emails.sales}`}>{SITE.emails.sales}</a> with your invoice or proposal number and a short description of the problem. We reply within 3 business days. An approved refund is paid to the original payment method, or by bank transfer when that is how you paid, within 14 days of approval. Bank or payment-processor fees may be deducted where the law allows.
      </p>

      <h2>6. Taxes and your legal rights</h2>
      <p>
        Refunds include any tax that was charged on the refunded amount. Nothing on this page reduces rights you have under the law of the {SITE.country} or any consumer protection that applies to you. See also our <Link to="/terms">terms of use</Link> and <Link to="/privacy">privacy policy</Link>.
      </p>

      <h2>7. Contact</h2>
      <p>
        Billing questions: <a href={`mailto:${SITE.emails.sales}`}>{SITE.emails.sales}</a>. General questions: <a href={`mailto:${SITE.emails.hello}`}>{SITE.emails.hello}</a>.
      </p>
    </LegalLayout>
  );
}
