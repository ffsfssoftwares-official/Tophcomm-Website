import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { SOLUTIONS } from "@/data/solutions";
import { getService } from "@/data/services";
import { getProduct } from "@/data/products";
import { Seo } from "@/components/Seo";
import { PageHeader } from "@/components/PageHeader";
import { Reveal } from "@/components/Reveal";
import { CtaBand } from "@/components/sections/CtaBand";
import { Badge } from "@/components/ui/form-controls";
import { breadcrumbLd } from "@/lib/seo";
import { cn } from "@/lib/utils";

const ACCENT = {
  green: "border-primary/30 from-primary/[0.1]",
  blue: "border-brand-blue/30 from-brand-blue/[0.12]",
  orange: "border-brand-orange/30 from-brand-orange/[0.1]",
} as const;

export default function Solutions() {
  return (
    <>
      <Seo
        title="Solutions by industry"
        description="Solutions for construction and architecture, telecom and network, enterprise and SME, and government and public sector organizations."
        path="/solutions"
        jsonLd={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "Solutions", path: "/solutions" }])]}
      />
      <PageHeader
        eyebrow="Solutions"
        title={
          <>
            Shaped around <span className="text-primary">your industry.</span>
          </>
        }
        lead="The same engineering standard, applied to the realities of each sector."
        crumbs={[{ label: "Solutions" }]}
      />

      <section className="section-pad bg-background" aria-label="Industry solutions">
        <div className="container-x space-y-8">
          {SOLUTIONS.map((s) => (
            <Reveal key={s.slug}>
              <article
                id={s.slug}
                className={cn("scroll-mt-28 rounded-2xl border bg-gradient-to-br to-transparent p-7 md:p-10", ACCENT[s.accent])}
              >
                <h2 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">{s.title}</h2>
                <p className="mt-3 max-w-2xl text-base font-light leading-relaxed text-foreground/80">{s.summary}</p>

                <div className="mt-8 grid gap-8 md:grid-cols-2">
                  <div>
                    <h3 className="mb-3 text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">Typical challenges</h3>
                    <ul className="space-y-2.5 text-sm font-light text-foreground/90">
                      {s.challenges.map((c) => (
                        <li key={c} className="flex gap-3">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-orange" aria-hidden="true" />
                          {c}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="mb-3 text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">Our approach</h3>
                    <ul className="space-y-2.5 text-sm font-light text-foreground/90">
                      {s.approach.map((c) => (
                        <li key={c} className="flex gap-3">
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                          {c}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-border pt-6">
                  {s.services.map((slug) => {
                    const svc = getService(slug);
                    return svc ? (
                      <Link key={slug} to={`/services/${slug}`}>
                        <Badge tone="blue" className="transition-colors hover:bg-brand-blue/20">
                          {svc.title}
                        </Badge>
                      </Link>
                    ) : null;
                  })}
                  {s.products.map((slug) => {
                    const prd = getProduct(slug);
                    return prd ? (
                      <Link key={slug} to={`/products/${slug}`}>
                        <Badge tone="green" className="transition-colors hover:bg-primary/20">
                          {prd.name}
                        </Badge>
                      </Link>
                    ) : null;
                  })}
                  <Link to={`/get-quote`} className="ml-auto inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-widest text-primary">
                    Discuss your case <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </section>
      <CtaBand />
    </>
  );
}
