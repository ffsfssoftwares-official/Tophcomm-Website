import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { INSIGHTS } from "@/data/insights";
import { Seo } from "@/components/Seo";
import { PageHeader } from "@/components/PageHeader";
import { InsightCard } from "@/components/cards/InsightCard";
import { FilterChips } from "@/components/FilterChips";
import { Reveal } from "@/components/Reveal";
import { CtaBand } from "@/components/sections/CtaBand";
import { breadcrumbLd } from "@/lib/seo";

export default function Insights() {
  const [params, setParams] = useSearchParams();
  const tag = params.get("tag") ?? "";
  const tags = useMemo(() => Array.from(new Set(INSIGHTS.flatMap((i) => i.tags))).sort(), []);
  const list = useMemo(
    () => [...INSIGHTS].filter((i) => !tag || i.tags.includes(tag)).sort((a, b) => b.date.localeCompare(a.date)),
    [tag],
  );

  return (
    <>
      <Seo
        title="Insights"
        description="Practical articles on ERP selection, secure web architecture and telecom rollout delivery from Tophcomm Systems and FS Softwares."
        path="/insights"
        jsonLd={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "Insights", path: "/insights" }])]}
      />
      <PageHeader
        eyebrow="Insights"
        title={
          <>
            Practical thinking <span className="text-primary">from the field.</span>
          </>
        }
        lead="Guides and checklists for people who build, deploy and run complex systems."
        crumbs={[{ label: "Insights" }]}
      />
      <section className="section-pad bg-background" aria-label="Articles">
        <div className="container-x">
          <h2 className="sr-only">Articles</h2>
          <div className="mb-10">
            <FilterChips
              label="Topic"
              options={tags}
              value={tag}
              onChange={(v) => {
                const next = new URLSearchParams(params);
                if (v) next.set("tag", v);
                else next.delete("tag");
                setParams(next, { replace: true });
              }}
            />
          </div>
          <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {list.map((i, idx) => (
              <Reveal as="li" key={i.slug} delay={(idx % 3) * 0.07}>
                <InsightCard insight={i} />
              </Reveal>
            ))}
          </ul>
        </div>
      </section>
      <CtaBand />
    </>
  );
}
