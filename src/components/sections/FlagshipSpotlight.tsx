import { Link } from "react-router-dom";
import { ArrowRight, Download } from "lucide-react";
import { PRODUCTS, getProduct } from "@/data/products";
import { Icon } from "@/components/Icon";
import { Reveal } from "@/components/Reveal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/form-controls";

export function FlagshipSpotlight() {
  const erp = getProduct("fs-erp");
  if (!erp) return null;
  const modules = PRODUCTS.filter((p) => !p.flagship);

  return (
    <section aria-labelledby="flagship-title" className="section-pad relative overflow-hidden border-t border-border bg-background">
      <div className="pointer-events-none absolute -left-40 top-20 h-[28rem] w-[28rem] rounded-full bg-primary/10 blur-[140px]" aria-hidden="true" />
      <div className="container-x relative">
        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_1fr]">
          <Reveal>
            <div className="mb-5 flex flex-wrap items-center gap-3">
              <Badge tone="green">Flagship product</Badge>
              <Badge>{erp.status}</Badge>
            </div>
            <h2 id="flagship-title" className="h-display text-[clamp(1.875rem,4.2vw,3.25rem)]">
              FS Softwares <span className="text-primary">ERP</span>
            </h2>
            <p className="mt-2 text-lg font-light text-foreground/80">{erp.tagline}</p>
            <p className="mt-5 max-w-xl text-base font-light leading-relaxed text-muted-foreground">{erp.summary}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="xl" variant="hero">
                <Link to="/products/fs-erp">
                  Explore the ERP <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="xl" variant="outline" className="rounded-sm">
                <Link to="/downloads">
                  <Download /> Downloads
                </Link>
              </Button>
            </div>
          </Reveal>

          <Reveal delay={0.12}>
            <div className="relative mx-auto max-w-md">
              <div className="absolute inset-0 -z-10 scale-95 rounded-full bg-primary/20 blur-3xl" aria-hidden="true" />
              <img
                src="/brand/fs-softwares-dark.webp"
                width={499}
                height={446}
                alt="FS Softwares emblem: a green network-style F with an upward arrow"
                className="w-full rounded-2xl border border-primary/20 shadow-[0_0_80px_-20px_hsl(var(--primary)/0.5)]"
                loading="lazy"
                decoding="async"
              />
            </div>
          </Reveal>
        </div>

        {/* Feature bento */}
        <ul className="mt-16 grid auto-rows-fr gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {erp.features.map((f, i) => (
            <Reveal
              as="li"
              key={f}
              delay={i * 0.05}
              className={`glass-card flex items-start gap-3 p-5 ${i === 0 || i === 5 ? "lg:col-span-3" : "lg:col-span-2"}`}
            >
              <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                {i + 1}
              </span>
              <span className="text-sm font-light leading-relaxed text-foreground/90">{f}</span>
            </Reveal>
          ))}
        </ul>

        {/* Module carousel (scroll-snap). Product screenshots slot in here once supplied. */}
        <div className="mt-14">
          <h3 className="mb-4 text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">Modules</h3>
          <ul
            className="-mx-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-6 pb-4 md:-mx-10 md:px-10 lg:mx-0 lg:px-0"
            aria-label="ERP modules, scroll horizontally"
            tabIndex={0}
          >
            {modules.map((m) => (
              <li key={m.slug} className="w-64 shrink-0 snap-start">
                <Link
                  to={`/products/${m.slug}`}
                  className="glass-card group flex h-full flex-col gap-3 p-5 transition-colors hover:border-primary/40"
                >
                  <Icon name={m.icon} className="h-6 w-6 text-primary" />
                  <span className="font-semibold text-foreground">{m.name}</span>
                  <span className="text-xs font-light leading-relaxed text-muted-foreground">{m.tagline}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
