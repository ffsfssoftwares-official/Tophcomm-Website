import { CalendarDays, Clock, Mail, MapPin, ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { SITE } from "@/config";
import { useUI } from "@/context/UIContext";
import { Seo } from "@/components/Seo";
import { PageHeader } from "@/components/PageHeader";
import { Reveal } from "@/components/Reveal";
import { ContactForm } from "@/components/forms/ContactForm";
import { Button } from "@/components/ui/button";
import { breadcrumbLd } from "@/lib/seo";

const CHANNELS = [
  { label: "General", email: SITE.emails.hello },
  { label: "Sales and quotes", email: SITE.emails.sales },
  { label: "Support", email: SITE.emails.support },
] as const;

export default function Contact() {
  const { setBookingOpen } = useUI();
  return (
    <>
      <Seo
        title="Contact"
        description="Contact Tophcomm Systems and FS Softwares. Send a message, book a call or request a quote. We respond within one business day."
        path="/contact"
        jsonLd={[
          breadcrumbLd([{ name: "Home", path: "/" }, { name: "Contact", path: "/contact" }]),
          {
            "@context": "https://schema.org",
            "@type": "ContactPage",
            name: "Contact Tophcomm Systems",
            url: `${SITE.url}/contact`,
          },
        ]}
      />
      <PageHeader
        eyebrow="Contact"
        title={
          <>
            Let&apos;s talk about <span className="text-primary">your project.</span>
          </>
        }
        lead="Send us a message, book a call or request a formal quote. We respond within one business day."
        crumbs={[{ label: "Contact" }]}
      />

      <section className="section-pad bg-background" aria-label="Contact options">
        <div className="container-x grid gap-10 lg:grid-cols-[1.4fr_1fr]">
          <Reveal>
            <ContactForm />
          </Reveal>

          <Reveal delay={0.1} className="space-y-5">
            <div className="glass-card p-6">
              <CalendarDays className="mb-3 h-6 w-6 text-primary" aria-hidden="true" />
              <h2 className="text-lg font-semibold text-foreground">Book a call</h2>
              <p className="mt-1 text-sm font-light text-muted-foreground">Pick a time for a 30-minute discovery conversation.</p>
              <Button className="mt-4 w-full" onClick={() => setBookingOpen(true)}>
                Choose a time
              </Button>
            </div>

            <div className="glass-card p-6">
              <Mail className="mb-3 h-6 w-6 text-primary" aria-hidden="true" />
              <h2 className="text-lg font-semibold text-foreground">Email us</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {CHANNELS.map((c) => (
                  <li key={c.email} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-light text-muted-foreground">{c.label}</span>
                    <a href={`mailto:${c.email}`} className="font-medium text-foreground underline-offset-4 hover:text-primary hover:underline">
                      {c.email}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div className="glass-card p-6">
              <MapPin className="mb-3 h-6 w-6 text-primary" aria-hidden="true" />
              <h2 className="text-lg font-semibold text-foreground">Where we work</h2>
              <p className="mt-1 text-sm font-light text-muted-foreground">Based in the {SITE.country}. Serving clients worldwide, remotely and on site.</p>
              <p className="mt-3 flex items-center gap-2 text-xs font-light text-muted-foreground">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Typical response: within one business day
              </p>
            </div>

            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6">
              <ShieldAlert className="mb-3 h-6 w-6 text-destructive" aria-hidden="true" />
              <h2 className="text-lg font-semibold text-foreground">Found a vulnerability?</h2>
              <p className="mt-1 text-sm font-light text-muted-foreground">
                Please report it privately. See our{" "}
                <Link to="/security" className="text-primary underline underline-offset-4">
                  disclosure policy
                </Link>
                .
              </p>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
