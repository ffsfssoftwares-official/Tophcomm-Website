import { Link, useParams } from "react-router-dom";
import { ArrowRight, CheckCircle2, Download, MonitorSmartphone } from "lucide-react";
import { PRODUCTS, getProduct } from "@/data/products";
import { SERVICES } from "@/data/services";
import { Seo } from "@/components/Seo";
import { ShareBar } from "@/components/ShareBar";
import { PageHeader } from "@/components/PageHeader";
import { Icon } from "@/components/Icon";
import { Reveal } from "@/components/Reveal";
import { ProductCard } from "@/components/cards/ProductCard";
import { CtaBand } from "@/components/sections/CtaBand";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/form-controls";
import { breadcrumbLd, productLd } from "@/lib/seo";
import NotFound from "@/pages/NotFound";

export default function ProductDetail() {
  const { slug = "" } = useParams();
  const product = getProduct(slug);
  if (!product) return <NotFound />;

  const erp = getProduct("fs-erp");
  const services = SERVICES.filter((s) => s.relatedProducts.includes(product.slug));
  const siblings = product.flagship ? PRODUCTS.filter((p) => !p.flagship) : PRODUCTS.filter((p) => p.slug !== product.slug && !p.flagship).slice(0, 3);

  return (
    <>
      <Seo
        title={product.name}
        description={product.summary}
        path={`/products/${product.slug}`}
        image={product.flagship ? "/og/og-fs-softwares.jpg" : "/og/og-default.jpg"}
        jsonLd={[
          productLd(product),
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Products", path: "/products" },
            { name: product.name, path: `/products/${product.slug}` },
          ]),
        ]}
      />
      <PageHeader
        eyebrow={product.flagship ? "Flagship · FS Softwares" : "FS Softwares module"}
        title={product.name}
        lead={product.tagline}
        crumbs={[{ label: "Products", to: "/products" }, { label: product.name }]}
      >
        <div className="flex flex-wrap items-center gap-3">
          <Button asChild size="xl" variant="hero">
            <Link to={`/get-quote?product=${product.slug}`}>
              Request a quote <ArrowRight />
            </Link>
          </Button>
          <Button asChild size="xl" variant="heroOutline">
            <Link to={`/contact?topic=${encodeURIComponent("Products & demo")}`}>Request a demo</Link>
          </Button>
          <Badge tone="green">{product.status}</Badge>
        </div>
      </PageHeader>

      <section className="section-pad bg-background" aria-label="Product overview">
        <div className="container-x grid gap-12 lg:grid-cols-[1.3fr_1fr]">
          <Reveal>
            <span className="mb-6 inline-flex h-14 w-14 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary">
              <Icon name={product.icon} className="h-7 w-7" />
            </span>
            <p className="max-w-2xl text-lg font-light leading-relaxed text-foreground/90">{product.summary}</p>

            <h2 className="mb-4 mt-10 text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">Key capabilities</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {product.features.map((f) => (
                <li key={f} className="glass-card flex items-start gap-3 p-4 text-sm font-light text-foreground/90">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  {f}
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal delay={0.1}>
            <div className="glass-card space-y-6 p-7">
              <div>
                <h2 className="mb-3 text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">Deployment</h2>
                <ul className="flex flex-wrap gap-2">
                  {product.deployment.map((d) => (
                    <li key={d}>
                      <Badge tone="green">{d}</Badge>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h2 className="mb-3 text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">Built for</h2>
                <ul className="flex flex-wrap gap-2">
                  {product.industries.map((d) => (
                    <li key={d}>
                      <Badge>{d}</Badge>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h2 className="mb-3 text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">Pricing</h2>
                <p className="text-sm font-light text-foreground/90">Tailored to your team size and modules. Request a quote for a proposal.</p>
              </div>
              {product.deployment.includes("Windows installer") && (
                <Button asChild variant="outline" className="w-full">
                  <Link to="/downloads">
                    <Download /> Installers &amp; downloads
                  </Link>
                </Button>
              )}
            </div>
          </Reveal>
        </div>
      </section>

      {!product.flagship && erp && (
        <section className="border-t border-border bg-hero-bg py-14" aria-label="Part of the ERP">
          <div className="container-x flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="flex items-start gap-4">
              <MonitorSmartphone className="mt-1 h-6 w-6 text-primary" aria-hidden="true" />
              <p className="max-w-xl text-base font-light text-foreground/90">
                {product.name} is part of the <Link to="/products/fs-erp" className="text-primary underline underline-offset-4">FS Softwares ERP</Link>, sharing one data model with every other module.
              </p>
            </div>
            <Button asChild variant="outline">
              <Link to="/products/fs-erp">
                See the full ERP <ArrowRight />
              </Link>
            </Button>
          </div>
        </section>
      )}

      {services.length > 0 && (
        <section className="section-pad border-t border-border bg-background" aria-label="Related services">
          <div className="container-x">
            <p className="eyebrow mb-3">Services that pair well</p>
            <ul className="mt-6 grid gap-4 md:grid-cols-3">
              {services.map((s) => (
                <li key={s.slug}>
                  <Link to={`/services/${s.slug}`} className="glass-card flex h-full flex-col gap-2 p-5 transition-colors hover:border-primary/40">
                    <span className="font-semibold text-foreground">{s.title}</span>
                    <span className="text-sm font-light text-muted-foreground">{s.tagline}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="section-pad border-t border-border bg-hero-bg" aria-label="More products">
        <div className="container-x">
          <p className="eyebrow mb-3">{product.flagship ? "Included modules" : "More modules"}</p>
          <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {siblings.map((p) => (
              <li key={p.slug}>
                <ProductCard product={p} />
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="border-t border-border py-6" aria-label="Share">
        <div className="container-x">
          <ShareBar path={`/products/${product.slug}`} title={product.name} />
        </div>
      </section>
      <CtaBand />
    </>
  );
}
