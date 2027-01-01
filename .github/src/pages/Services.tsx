import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import Fuse from "fuse.js";
import { Search, X } from "lucide-react";
import { SERVICES, type ServiceCategory } from "@/data/services";
import { Seo } from "@/components/Seo";
import { PageHeader } from "@/components/PageHeader";
import { ServiceCard } from "@/components/cards/ServiceCard";
import { FilterChips } from "@/components/FilterChips";
import { Reveal } from "@/components/Reveal";
import { CtaBand } from "@/components/sections/CtaBand";
import { Input } from "@/components/ui/form-controls";
import { Button } from "@/components/ui/button";
import { breadcrumbLd } from "@/lib/seo";

const CATEGORIES: ServiceCategory[] = ["Telecom", "Software", "Advisory"];

export default function Services() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const category = (params.get("category") as ServiceCategory | null) ?? "";

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const fuse = useMemo(
    () => new Fuse(SERVICES, { keys: ["title", "tagline", "summary", "deliverables"], threshold: 0.35, ignoreLocation: true }),
    [],
  );

  const list = useMemo(() => {
    const base = q.trim() ? fuse.search(q.trim()).map((r) => r.item) : SERVICES;
    return category ? base.filter((s) => s.category === category) : base;
  }, [q, category, fuse]);

  const hasFilters = Boolean(q || category);

  return (
    <>
      <Seo
        title="Services"
        description="Telecom infrastructure services, network deployment, enterprise software development, ERP implementation, cybersecurity advisory and programme management from Tophcomm Systems."
        path="/services"
        jsonLd={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "Services", path: "/services" }])]}
      />
      <PageHeader
        eyebrow="Services"
        title={
          <>
            Engineering services, <span className="text-primary">delivered right.</span>
          </>
        }
        lead="Six service lines covering infrastructure, software and advisory, each with defined deliverables, quality gates and documented handover."
        crumbs={[{ label: "Services" }]}
      />

      <section className="section-pad bg-background" aria-label="Service catalogue">
        <div className="container-x">
          <h2 className="sr-only">Service catalogue</h2>
          <div className="mb-10 space-y-5">
            <div className="relative max-w-md">
              <label htmlFor="svc-q" className="sr-only">
                Search services
              </label>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input id="svc-q" type="search" value={q} onChange={(e) => set("q", e.target.value)} placeholder="Search services" className="pl-9" />
            </div>
            <FilterChips label="Type" options={CATEGORIES} value={category} onChange={(v) => set("category", v)} />
            <p className="text-sm font-light text-muted-foreground" role="status" aria-live="polite">
              {list.length} {list.length === 1 ? "service" : "services"}
            </p>
          </div>

          {list.length > 0 ? (
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((s, i) => (
                <Reveal as="li" key={s.slug} delay={(i % 3) * 0.07}>
                  <ServiceCard service={s} />
                </Reveal>
              ))}
            </ul>
          ) : (
            <div className="glass-card flex flex-col items-center gap-4 px-6 py-16 text-center">
              <p className="text-lg font-medium text-foreground">No services match your filters.</p>
              <p className="text-sm font-light text-muted-foreground">Try a different keyword or clear the filters.</p>
              {hasFilters && (
                <Button variant="outline" onClick={() => setParams({}, { replace: true })}>
                  <X /> Clear filters
                </Button>
              )}
            </div>
          )}
        </div>
      </section>
      <CtaBand />
    </>
  );
}
