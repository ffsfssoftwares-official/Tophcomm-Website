import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { INSIGHTS } from "@/data/insights";
import { InsightCard } from "@/components/cards/InsightCard";
import { Reveal } from "@/components/Reveal";
import { SectionHeading } from "@/components/sections/SectionHeading";
import { Button } from "@/components/ui/button";

export function InsightsPreview() {
  const latest = [...INSIGHTS].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  return (
    <section aria-labelledby="insights-title" className="section-pad border-t border-border bg-hero-bg">
      <div className="container-x">
        <SectionHeading
          eyebrow="Insights"
          title={<span id="insights-title">Practical thinking from the field.</span>}
          action={
            <Button asChild variant="outline">
              <Link to="/insights">
                All insights <ArrowRight />
              </Link>
            </Button>
          }
        />
        <ul className="grid gap-5 md:grid-cols-3">
          {latest.map((i, idx) => (
            <Reveal as="li" key={i.slug} delay={idx * 0.08}>
              <InsightCard insight={i} />
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}
