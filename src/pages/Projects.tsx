import { Link } from "react-router-dom";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { CONTENT_FLAGS } from "@/config";
import { ENGAGEMENT_MODEL, PROJECTS } from "@/data/projects";
import { Seo } from "@/components/Seo";
import { PageHeader } from "@/components/PageHeader";
import { Reveal } from "@/components/Reveal";
import { CtaBand } from "@/components/sections/CtaBand";
import { Badge } from "@/components/ui/form-controls";
import { Button } from "@/components/ui/button";
import { breadcrumbLd } from "@/lib/seo";

export default function Projects() {
  const showCases = CONTENT_FLAGS.showCaseStudies && PROJECTS.length > 0;

  return (
    <>
      <Seo
        title="Projects"
        description="How Tophcomm Systems and FS Softwares run engagements, and how to request references under NDA."
        path="/projects"
        jsonLd={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "Projects", path: "/projects" }])]}
      />
      <PageHeader
        eyebrow="Projects"
        title={
          <>
            Delivery you can <span className="text-primary">verify.</span>
          </>
        }
        lead={
          showCases
            ? "Selected engagements and the results they delivered."
            : "Many of our engagements are confidential. We share detailed references and outcomes directly, under NDA, once we understand your needs."
        }
        crumbs={[{ label: "Projects" }]}
      />

      {showCases ? (
        <section className="section-pad bg-background" aria-label="Case studies">
          <div className="container-x">
            <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {PROJECTS.map((p, i) => (
                <Reveal as="li" key={p.slug} delay={(i % 3) * 0.07}>
                  <article className="glass-card group relative flex h-full flex-col p-6 transition-all hover:-translate-y-1 hover:border-primary/40">
                    <Badge tone="blue" className="mb-4 w-fit">
                      {p.sector}
                    </Badge>
                    <h2 className="text-lg font-semibold text-foreground">
                      <Link to={`/projects/${p.slug}`} className="after:absolute after:inset-0 after:content-['']">
                        {p.title}
                      </Link>
                    </h2>
                    <p className="mt-2 flex-1 text-sm font-light text-muted-foreground">{p.summary}</p>
                    <p className="mt-5 text-xs uppercase tracking-widest text-muted-foreground">
                      {p.client} · {p.year}
                    </p>
                  </article>
                </Reveal>
              ))}
            </ul>
          </div>
        </section>
      ) : (
        <section className="section-pad bg-background" aria-label="Case studies in preparation">
          <div className="container-x">
            <Reveal className="glass-card flex flex-col items-start gap-6 p-8 md:flex-row md:items-center md:justify-between md:p-10">
              <div className="flex items-start gap-5">
                <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 text-primary">
                  <ShieldCheck className="h-6 w-6" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-xl font-semibold text-foreground">Published case studies are coming soon</h2>
                  <p className="mt-2 max-w-xl text-sm font-light leading-relaxed text-muted-foreground">
                    We respect client confidentiality. Ask for references relevant to your sector and we will arrange a conversation under NDA.
                  </p>
                </div>
              </div>
              <Button asChild size="lg" className="shrink-0">
                <Link to="/contact?topic=General%20enquiry">
                  Request references <ArrowRight />
                </Link>
              </Button>
            </Reveal>
          </div>
        </section>
      )}

      <section className="section-pad border-t border-border bg-hero-bg" aria-label="Engagement model">
        <div className="container-x">
          <p className="eyebrow mb-3">Engagement model</p>
          <h2 className="h-display mb-10 max-w-2xl text-[clamp(1.75rem,3.5vw,2.5rem)]">How every project runs.</h2>
          <ol className="grid gap-5 md:grid-cols-4">
            {ENGAGEMENT_MODEL.map((s, i) => (
              <Reveal as="li" key={s.step} delay={i * 0.08} className="glass-card p-6">
                <span className="text-xs font-bold tracking-widest text-primary">{s.step}</span>
                <h3 className="mt-2 text-lg font-semibold text-foreground">{s.title}</h3>
                <p className="mt-2 text-sm font-light leading-relaxed text-muted-foreground">{s.text}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>
      <CtaBand />
    </>
  );
}
