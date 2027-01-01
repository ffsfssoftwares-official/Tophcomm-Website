import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { PRODUCTS, type Deployment } from "@/data/products";
import { ProductCard } from "@/components/cards/ProductCard";
import { Reveal } from "@/components/Reveal";
import { SectionHeading } from "@/components/sections/SectionHeading";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const TABS: { value: "all" | Deployment; label: string }[] = [
  { value: "all", label: "All" },
  { value: "Windows installer", label: "Windows installer" },
  { value: "Local", label: "Local" },
  { value: "Hybrid", label: "Hybrid" },
  { value: "Cloud", label: "Cloud" },
];

export function ProductDiscovery() {
  return (
    <section aria-labelledby="products-title" className="section-pad border-t border-border bg-hero-bg">
      <div className="container-x">
        <SectionHeading
          eyebrow="Product discovery"
          title={<span id="products-title">Find the right module for how you deploy.</span>}
          lead="Filter by deployment, compare up to three products, then request a tailored quote."
          action={
            <Button asChild variant="outline">
              <Link to="/products">
                Full catalogue <ArrowRight />
              </Link>
            </Button>
          }
        />

        <Tabs defaultValue="all">
          <TabsList aria-label="Filter products by deployment">
            {TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {TABS.map((t) => {
            const list = t.value === "all" ? PRODUCTS : PRODUCTS.filter((p) => p.deployment.includes(t.value as Deployment));
            return (
              <TabsContent key={t.value} value={t.value}>
                <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {list.slice(0, 6).map((p, i) => (
                    <Reveal as="li" key={p.slug} delay={(i % 3) * 0.06}>
                      <ProductCard product={p} />
                    </Reveal>
                  ))}
                </ul>
              </TabsContent>
            );
          })}
        </Tabs>
      </div>
    </section>
  );
}
