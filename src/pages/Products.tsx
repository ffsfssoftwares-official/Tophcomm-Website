import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import Fuse from "fuse.js";
import { Search, X } from "lucide-react";
import {
  PRODUCTS,
  PRODUCT_CATEGORIES,
  PRODUCT_DEPLOYMENTS,
  PRODUCT_INDUSTRIES,
  type Deployment,
  type Industry,
  type ProductCategory,
} from "@/data/products";
import { Seo } from "@/components/Seo";
import { PageHeader } from "@/components/PageHeader";
import { ProductCard } from "@/components/cards/ProductCard";
import { FilterChips } from "@/components/FilterChips";
import { Reveal } from "@/components/Reveal";
import { CtaBand } from "@/components/sections/CtaBand";
import { Input } from "@/components/ui/form-controls";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { breadcrumbLd } from "@/lib/seo";

type Sort = "featured" | "name";

export default function Products() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const category = (params.get("category") as ProductCategory | null) ?? "";
  const industry = (params.get("industry") as Industry | null) ?? "";
  const deployment = (params.get("deployment") as Deployment | null) ?? "";
  const sort: Sort = params.get("sort") === "name" ? "name" : "featured";

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const fuse = useMemo(
    () => new Fuse(PRODUCTS, { keys: ["name", "tagline", "summary", "features"], threshold: 0.35, ignoreLocation: true }),
    [],
  );

  const list = useMemo(() => {
    let items = q.trim() ? fuse.search(q.trim()).map((r) => r.item) : [...PRODUCTS];
    if (category) items = items.filter((p) => p.category === category);
    if (industry) items = items.filter((p) => p.industries.includes(industry));
    if (deployment) items = items.filter((p) => p.deployment.includes(deployment));
    if (sort === "name") items.sort((a, b) => a.name.localeCompare(b.name));
    else if (!q.trim()) items.sort((a, b) => Number(Boolean(b.flagship)) - Number(Boolean(a.flagship)));
    return items;
  }, [q, category, industry, deployment, sort, fuse]);

  const hasFilters = Boolean(q || category || industry || deployment);

  return (
    <>
      <Seo
        title="Products"
        description="Explore FS Softwares products: the Construction and Architectural Management ERP and its project costing, procurement, inventory, accounting, document control and reporting modules."
        path="/products"
        jsonLd={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "Products", path: "/products" }])]}
      />
      <PageHeader
        eyebrow="Products by FS Softwares"
        title={
          <>
            Software built for <span className="text-primary">how projects run.</span>
          </>
        }
        lead="Discover the ERP and its modules. Filter by category, industry and deployment, then compare up to three side by side."
        crumbs={[{ label: "Products" }]}
      />

      <section className="section-pad bg-background" aria-label="Product catalogue">
        <div className="container-x">
          <h2 className="sr-only">Product catalogue</h2>
          <div className="mb-10 space-y-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full max-w-md">
                <label htmlFor="prd-q" className="sr-only">
                  Search products
                </label>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input id="prd-q" type="search" value={q} onChange={(e) => set("q", e.target.value)} placeholder="Search products and features" className="pl-9" />
              </div>
              <div className="flex items-center gap-3">
                <label htmlFor="prd-sort" className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
                  Sort
                </label>
                <Select id="prd-sort" value={sort} onChange={(e) => set("sort", e.target.value === "featured" ? "" : e.target.value)} className="w-44">
                  <option value="featured">Featured first</option>
                  <option value="name">Name A to Z</option>
                </Select>
              </div>
            </div>
            <FilterChips label="Category" options={PRODUCT_CATEGORIES} value={category} onChange={(v) => set("category", v)} />
            <FilterChips label="Industry" options={PRODUCT_INDUSTRIES} value={industry} onChange={(v) => set("industry", v)} />
            <FilterChips label="Deployment" options={PRODUCT_DEPLOYMENTS} value={deployment} onChange={(v) => set("deployment", v)} />
            <div className="flex items-center justify-between">
              <p className="text-sm font-light text-muted-foreground" role="status" aria-live="polite">
                {list.length} {list.length === 1 ? "product" : "products"}
              </p>
              {hasFilters && (
                <Button variant="ghost" size="sm" onClick={() => setParams({}, { replace: true })}>
                  <X /> Clear filters
                </Button>
              )}
            </div>
          </div>

          {list.length > 0 ? (
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((p, i) => (
                <Reveal as="li" key={p.slug} delay={(i % 3) * 0.07}>
                  <ProductCard product={p} />
                </Reveal>
              ))}
            </ul>
          ) : (
            <div className="glass-card flex flex-col items-center gap-4 px-6 py-16 text-center">
              <p className="text-lg font-medium text-foreground">No products match your filters.</p>
              <p className="text-sm font-light text-muted-foreground">Try removing a filter or searching a broader term.</p>
              <Button variant="outline" onClick={() => setParams({}, { replace: true })}>
                <X /> Clear filters
              </Button>
            </div>
          )}
        </div>
      </section>
      <CtaBand title="Not sure which module fits?" text="Describe how your projects run and we will recommend a starting configuration." />
    </>
  );
}
