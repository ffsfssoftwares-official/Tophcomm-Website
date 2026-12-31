import { Link } from "react-router-dom";
import { FileLock2, Globe2, KeyRound, Mail, Network, PackageCheck, ScanLine, ShieldCheck } from "lucide-react";
import { SITE } from "@/config";
import { Seo } from "@/components/Seo";
import { PageHeader } from "@/components/PageHeader";
import { Reveal } from "@/components/Reveal";
import { Button } from "@/components/ui/button";
import { breadcrumbLd } from "@/lib/seo";

const CONTROLS = [
  { icon: Globe2, title: "Encrypted in transit", text: "HTTPS everywhere with TLS 1.2 or higher, HSTS and automatic redirects from HTTP." },
  { icon: Network, title: "Protected at the edge", text: "A managed web application firewall, DDoS mitigation and bot defence sit in front of the site." },
  { icon: ShieldCheck, title: "Hardened browser policy", text: "Strict Content Security Policy, frame protection, referrer and permissions policies limit what a page can do." },
  { icon: FileLock2, title: "Static-first architecture", text: "No application server or database on the public site, which removes entire classes of attack." },
  { icon: ScanLine, title: "Defended forms", text: "Human verification, input validation on client and server, request size limits and rate limiting." },
  { icon: PackageCheck, title: "Supply-chain controls", text: "Pinned dependencies, automated vulnerability scanning, code analysis and protected branches." },
  { icon: KeyRound, title: "Access discipline", text: "Two-factor authentication, least-privilege access and no secrets stored in source control." },
  { icon: Mail, title: "Email authentication", text: "SPF, DKIM and DMARC protect our domain from spoofing." },
] as const;

export default function Security() {
  return (
    <>
      <Seo
        title="Security & trust"
        description="How Tophcomm Systems protects its website and your data, and how to report a vulnerability responsibly."
        path="/security"
        jsonLd={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "Security", path: "/security" }])]}
      />
      <PageHeader
        eyebrow="Security & trust"
        title={
          <>
            Security is a <span className="text-primary">feature,</span> not an afterthought.
          </>
        }
        lead="Our public website follows the same security principles we apply to client systems. Here is what protects it, and how to tell us if you find a problem."
        crumbs={[{ label: "Security" }]}
      />

      <section className="section-pad bg-background" aria-label="Security controls">
        <div className="container-x">
          <p className="eyebrow mb-3">Controls</p>
          <h2 className="h-display mb-10 max-w-2xl text-[clamp(1.75rem,3.5vw,2.5rem)]">Defence in depth.</h2>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {CONTROLS.map((c, i) => (
              <Reveal as="li" key={c.title} delay={(i % 4) * 0.06} className="glass-card p-6">
                <c.icon className="mb-4 h-7 w-7 text-primary" aria-hidden="true" />
                <h3 className="text-base font-semibold text-foreground">{c.title}</h3>
                <p className="mt-2 text-sm font-light leading-relaxed text-muted-foreground">{c.text}</p>
              </Reveal>
            ))}
          </ul>
        </div>
      </section>

      <section className="section-pad border-t border-border bg-hero-bg" id="disclosure" aria-label="Vulnerability disclosure">
        <div className="container-x grid gap-12 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <p className="eyebrow mb-3">Responsible disclosure</p>
            <h2 className="h-display mb-6 text-[clamp(1.75rem,3.5vw,2.5rem)]">Found a vulnerability? Tell us.</h2>
            <div className="space-y-4 text-base font-light leading-relaxed text-foreground/85">
              <p>
                We welcome reports from security researchers. Email{" "}
                <a href={`mailto:${SITE.emails.security}`} className="text-primary underline underline-offset-4">
                  {SITE.emails.security}
                </a>{" "}
                with a clear description, steps to reproduce and any proof of concept. Our machine-readable policy is at{" "}
                <a href="/.well-known/security.txt" className="text-primary underline underline-offset-4">
                  /.well-known/security.txt
                </a>
                .
              </p>
              <h3 className="pt-2 text-sm font-semibold uppercase tracking-widest text-foreground">What we ask</h3>
              <ul className="list-disc space-y-2 pl-5">
                <li>Give us reasonable time to investigate and fix the issue before any public disclosure.</li>
                <li>Do not access, modify or delete data that is not yours, and avoid privacy violations and service disruption.</li>
                <li>Do not run automated high-volume scans, social engineering or physical attacks.</li>
              </ul>
              <h3 className="pt-2 text-sm font-semibold uppercase tracking-widest text-foreground">What you can expect</h3>
              <ul className="list-disc space-y-2 pl-5">
                <li>Acknowledgement within three business days.</li>
                <li>Good-faith treatment of research that follows this policy, with no legal action taken against you.</li>
                <li>Credit for valid findings if you would like it. We do not currently operate a paid bounty programme.</li>
              </ul>
            </div>
          </div>
          <div className="glass-card h-fit p-7">
            <h3 className="mb-4 text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">In scope</h3>
            <ul className="space-y-2 text-sm font-light text-foreground/90">
              <li>tophcomm.systems and its subdomains</li>
              <li>The forms API at forms.tophcomm.systems</li>
              <li>Our Windows installers distributed from this site</li>
            </ul>
            <h3 className="mb-4 mt-8 text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">Out of scope</h3>
            <ul className="space-y-2 text-sm font-light text-foreground/90">
              <li>Third-party services we embed (report those to the vendor)</li>
              <li>Denial-of-service testing</li>
              <li>Missing best-practice headers with no demonstrable impact</li>
            </ul>
            <Button asChild className="mt-8 w-full">
              <a href={`mailto:${SITE.emails.security}?subject=Vulnerability%20report`}>Report a vulnerability</a>
            </Button>
          </div>
        </div>
      </section>

      <section className="section-pad border-t border-border bg-background" aria-label="Privacy">
        <div className="container-x">
          <p className="eyebrow mb-3">Privacy</p>
          <h2 className="h-display mb-4 max-w-2xl text-[clamp(1.5rem,3vw,2.25rem)]">Your data, handled carefully.</h2>
          <p className="max-w-2xl text-base font-light leading-relaxed text-foreground/85">
            We use cookie-less analytics and collect only the details you send us through our forms. Read the{" "}
            <Link to="/privacy" className="text-primary underline underline-offset-4">
              privacy policy
            </Link>{" "}
            for how we use, store and protect that information.
          </p>
        </div>
      </section>
    </>
  );
}
