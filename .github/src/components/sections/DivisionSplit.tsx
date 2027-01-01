import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Reveal } from "@/components/Reveal";
import { SectionHeading } from "@/components/sections/SectionHeading";

export function DivisionSplit() {
  return (
    <section aria-labelledby="divisions-title" className="section-pad bg-hero-bg">
      <div className="container-x">
        <SectionHeading
          eyebrow="Two brands. One standard."
          title={<span id="divisions-title">Infrastructure that performs. Software that scales.</span>}
          lead="Tophcomm Systems delivers the services. FS Softwares builds the products. Together they cover the full path from network to enterprise operations."
        />

        <div className="grid gap-6 lg:grid-cols-2">
          <Reveal>
            <article className="relative h-full overflow-hidden rounded-2xl border border-brand-blue/30 bg-gradient-to-br from-brand-blue/[0.14] via-transparent to-brand-orange/[0.06] p-8 md:p-10">
              <div className="mb-8 flex items-center gap-4">
                <img src="/brand/ts-mark-128.webp" width={64} height={64} alt="Tophcomm Systems emblem" className="h-16 w-16 rounded-full ring-1 ring-foreground/15" loading="lazy" decoding="async" />
                <div>
                  <p className="text-xs font-medium uppercase tracking-[0.22em] text-blue-text">Services division</p>
                  <h3 className="text-2xl font-bold tracking-tight text-foreground">
                    TOPH<span className="text-blue-text">COMM</span>{" "}
                    <span className="font-light text-muted-foreground">SYSTEMS</span>
                  </h3>
                </div>
              </div>
              <p className="max-w-md text-base font-light leading-relaxed text-foreground/80">
                Telecom infrastructure services, network deployment, enterprise software development, security advisory and programme management, delivered with engineering discipline.
              </p>
              <Link
                to="/services"
                className="group mt-8 inline-flex items-center gap-2 text-sm font-medium uppercase tracking-widest text-foreground transition-colors hover:text-blue-text"
              >
                Explore services <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </Link>
            </article>
          </Reveal>

          <Reveal delay={0.12}>
            <article className="relative h-full overflow-hidden rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/[0.14] via-transparent to-transparent p-8 md:p-10">
              <div className="mb-8 flex items-center gap-4">
                <img src="/brand/fs-mark-128.webp" width={64} height={64} alt="FS Softwares emblem" className="h-16 w-16 rounded-full ring-1 ring-foreground/15" loading="lazy" decoding="async" />
                <div>
                  <p className="text-xs font-medium uppercase tracking-[0.22em] text-primary">Products division</p>
                  <h3 className="text-2xl font-bold tracking-tight text-foreground">
                    FS <span className="font-light text-muted-foreground">SOFTWARES</span>
                  </h3>
                </div>
              </div>
              <p className="max-w-md text-base font-light leading-relaxed text-foreground/80">
                The Construction &amp; Architectural Management ERP and its modules: project costing, procurement, inventory, accounting, document control and reporting.
              </p>
              <Link
                to="/products"
                className="group mt-8 inline-flex items-center gap-2 text-sm font-medium uppercase tracking-widest text-foreground transition-colors hover:text-primary"
              >
                Explore products <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </Link>
            </article>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
