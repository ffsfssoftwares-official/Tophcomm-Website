import { Link, useParams } from "react-router-dom";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { getService } from "@/data/services";
import { getProduct } from "@/data/products";
import { ENGAGEMENT_MODEL } from "@/data/projects";
import { Seo } from "@/components/Seo";
import { ShareBar } from "@/components/ShareBar";
import { PageHeader } from "@/components/PageHeader";
import { Icon } from "@/components/Icon";
import { Reveal } from "@/components/Reveal";
import { CtaBand } from "@/components/sections/CtaBand";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/form-controls";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { breadcrumbLd, faqLd, serviceLd } from "@/lib/seo";
import NotFound from "@/pages/NotFound";

export default function ServiceDetail() {
  const { slug = "" } = useParams();
  const service = getService(slug);
  if (!service) return <NotFound />;

  const related = service.relatedProducts.map(getProduct).filter((p): p is NonNullable<typeof p> => Boolean(p));

  return (
    <>
      <Seo
        title={service.title}
        description={service.summary}
        path={`/services/${service.slug}`}
        jsonLd={[
          serviceLd(service),
          faqLd(service.faqs),
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Services", path: "/services" },
            { name: service.title, path: `/services/${service.slug}` },
          ]),
        ]}
      />
      <PageHeader
        eyebrow={service.category}
        title={service.title}
        lead={service.summary}
        crumbs={[{ label: "Services", to: "/services" }, { label: service.title }]}
      >
        <div className="flex flex-wrap gap-3">
          <Button asChild size="xl" variant="hero">
            <Link to={`/get-quote?service=${service.slug}`}>
              Request a quote <ArrowRight />
            </Link>
          </Button>
          <Button asChild size="xl" variant="outline" className="rounded-sm">
            <Link to={`/contact?topic=Services`}>Talk to us</Link>
          </Button>
        </div>
      </PageHeader>

      <section className="section-pad bg-background" aria-label="Overview">
        <div className="container-x grid gap-12 lg:grid-cols-[1.2fr_1fr]">
          <Reveal>
            <span className="mb-6 inline-flex h-14 w-14 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary">
              <Icon name={service.icon} className="h-7 w-7" />
            </span>
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">{service.tagline}</h2>

            <h3 className="mb-4 mt-10 text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">What you receive</h3>
            <ul className="space-y-3">
              {service.deliverables.map((d) => (
                <li key={d} className="flex items-start gap-3 text-base font-light text-foreground/90">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                  {d}
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal delay={0.1}>
            <div className="glass-card p-7">
              <h3 className="mb-4 text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">Outcomes you can expect</h3>
              <ul className="space-y-4">
                {service.outcomes.map((o) => (
                  <li key={o} className="border-l-2 border-primary/60 pl-4 text-sm font-light leading-relaxed text-foreground/90">
                    {o}
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="section-pad border-t border-border bg-hero-bg" aria-label="How we deliver">
        <div className="container-x">
          <p className="eyebrow mb-3">How we deliver</p>
          <h2 className="h-display mb-10 text-[clamp(1.75rem,3.5vw,2.5rem)]">Four stages, one standard.</h2>
          <ol className="grid gap-5 md:grid-cols-4">
            {ENGAGEMENT_MODEL.map((s) => (
              <li key={s.step} className="glass-card p-5">
                <span className="text-xs font-bold tracking-widest text-primary">{s.step}</span>
                <h3 className="mt-2 text-base font-semibold text-foreground">{s.title}</h3>
                <p className="mt-2 text-sm font-light leading-relaxed text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section-pad border-t border-border bg-background" aria-label="Frequently asked questions">
        <div className="container-x grid gap-12 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <p className="eyebrow mb-3">FAQ</p>
            <h2 className="h-display text-[clamp(1.75rem,3.5vw,2.5rem)]">Common questions</h2>
            {related.length > 0 && (
              <div className="mt-10">
                <h3 className="mb-3 text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">Related products</h3>
                <ul className="flex flex-wrap gap-2">
                  {related.map((p) => (
                    <li key={p.slug}>
                      <Link to={`/products/${p.slug}`}>
                        <Badge tone="green" className="transition-colors hover:bg-primary/20">
                          {p.name}
                        </Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <Accordion type="single" collapsible defaultValue="faq-0">
            {service.faqs.map((f, i) => (
              <AccordionItem key={f.q} value={`faq-${i}`}>
                <AccordionTrigger>{f.q}</AccordionTrigger>
                <AccordionContent>{f.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>
      <section className="border-t border-border py-6" aria-label="Share">
        <div className="container-x">
          <ShareBar path={`/services/${service.slug}`} title={service.title} />
        </div>
      </section>
      <CtaBand />
    </>
  );
}
