import { Link } from "react-router-dom";
import { ArrowRight, Gauge, Lock, MessageSquareText, Target } from "lucide-react";
import { CREDENTIALS } from "@/config";
import { Seo } from "@/components/Seo";
import { PageHeader } from "@/components/PageHeader";
import { Reveal } from "@/components/Reveal";
import { CtaBand } from "@/components/sections/CtaBand";
import { Button } from "@/components/ui/button";
import { breadcrumbLd, organizationLd } from "@/lib/seo";

const VALUES = [
  { icon: Gauge, title: "Engineering discipline", text: "Clear scope, quality gates and documented handover on every engagement." },
  { icon: Lock, title: "Secure by design", text: "Security and privacy are requirements from the first sprint, not a final checklist." },
  { icon: MessageSquareText, title: "Plain-spoken delivery", text: "Honest status, early escalation of risks and no jargon between you and the work." },
  { icon: Target, title: "Accountable outcomes", text: "We measure ourselves by what runs in production and what your teams can sustain." },
] as const;

export default function About() {
  return (
    <>
      <Seo
        title="About"
        description="Tophcomm Systems delivers telecom infrastructure services and enterprise software. FS Softwares is our products division, building the Construction and Architectural Management ERP."
        path="/about"
        jsonLd={[organizationLd(), breadcrumbLd([{ name: "Home", path: "/" }, { name: "About", path: "/about" }])]}
      />
      <PageHeader
        eyebrow="About"
        title={
          <>
            Integrated innovation. <span className="text-primary">Smart solutions.</span>
          </>
        }
        lead="Our roots are in telecom infrastructure services in the Philippines. Today we combine that delivery discipline with purpose-built enterprise software."
        crumbs={[{ label: "About" }]}
      />

      <section className="section-pad bg-background" aria-label="Mission">
        <div className="container-x grid gap-12 lg:grid-cols-2">
          <Reveal>
            <p className="eyebrow mb-3">Mission</p>
            <h2 className="h-display text-[clamp(1.75rem,3.6vw,2.75rem)]">Make complex operations simple, visible and secure.</h2>
          </Reveal>
          <Reveal delay={0.1}>
            <div className="space-y-5 text-base font-light leading-relaxed text-foreground/85 md:text-lg">
              <p>
                Infrastructure programmes and construction projects fail in the gaps: between teams, between systems and between the plan and the site. We exist to close those gaps.
              </p>
              <p>
                <strong className="font-semibold text-foreground">Tophcomm Systems</strong> provides the services: delivery support, deployment, software development and advisory.{" "}
                <strong className="font-semibold text-foreground">FS Softwares</strong> builds the products, led by an ERP designed for construction and architectural management.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="section-pad border-t border-border bg-hero-bg" aria-label="Values">
        <div className="container-x">
          <p className="eyebrow mb-3">Principles</p>
          <h2 className="h-display mb-12 max-w-2xl text-[clamp(1.75rem,3.5vw,2.5rem)]">How we work.</h2>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {VALUES.map((v, i) => (
              <Reveal as="li" key={v.title} delay={i * 0.08} className="glass-card p-6">
                <v.icon className="mb-4 h-7 w-7 text-primary" aria-hidden="true" />
                <h3 className="text-lg font-semibold text-foreground">{v.title}</h3>
                <p className="mt-2 text-sm font-light leading-relaxed text-muted-foreground">{v.text}</p>
              </Reveal>
            ))}
          </ul>
        </div>
      </section>

      <section className="section-pad border-t border-border bg-background" aria-label="Brand family">
        <div className="container-x">
          <p className="eyebrow mb-3">The brands</p>
          <h2 className="h-display mb-12 max-w-2xl text-[clamp(1.75rem,3.5vw,2.5rem)]">One family, two focuses.</h2>
          <div className="grid gap-6 md:grid-cols-2">
            <Reveal className="glass-card flex flex-col items-center gap-5 p-8 text-center">
              <img
                src="/brand/tophcomm-logo-light.webp"
                width={511}
                height={560}
                alt="Tophcomm Systems logo: an interlocking blue and orange knot with an upward arrow"
                className="h-56 w-auto rounded-xl"
                loading="lazy"
                decoding="async"
              />
              <div>
                <h3 className="text-lg font-semibold text-foreground">Tophcomm Systems</h3>
                <p className="mt-1 text-sm font-light text-muted-foreground">Services: infrastructure, deployment, software and advisory.</p>
              </div>
            </Reveal>
            <Reveal delay={0.1} className="glass-card flex flex-col items-center gap-5 p-8 text-center">
              <img
                src="/brand/fs-softwares-light.webp"
                width={515}
                height={557}
                alt="FS Softwares logo: a green network-style F with an upward arrow"
                className="h-56 w-auto rounded-xl"
                loading="lazy"
                decoding="async"
              />
              <div>
                <h3 className="text-lg font-semibold text-foreground">FS Softwares</h3>
                <p className="mt-1 text-sm font-light text-muted-foreground">Products: the Construction &amp; Architectural Management ERP.</p>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      <section className="border-y border-border bg-hero-bg py-14" aria-label="Credentials">
        <div className="container-x flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
          <div className="max-w-xl">
            <p className="eyebrow mb-3">Leadership credentials</p>
            <p className="text-xl font-light leading-relaxed text-foreground/90">
              Our founder holds certifications across lean, project management, supply chain and information security.
            </p>
          </div>
          <div className="flex flex-col items-start gap-5">
            <ul className="flex flex-wrap gap-3" aria-label="Certifications">
              {CREDENTIALS.map((c) => (
                <li key={c} className="rounded-lg border border-border bg-muted/50 px-4 py-2.5 text-sm font-semibold text-foreground">
                  {c}
                </li>
              ))}
            </ul>
            <Button asChild variant="outline">
              <Link to="/team">
                Meet the team <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      </section>
      <CtaBand />
    </>
  );
}
