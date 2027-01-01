import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { SERVICES } from "@/data/services";
import { ServiceCard } from "@/components/cards/ServiceCard";
import { Reveal } from "@/components/Reveal";
import { SectionHeading } from "@/components/sections/SectionHeading";
import { Button } from "@/components/ui/button";

export function ServicesGrid() {
  return (
    <section aria-labelledby="services-title" className="section-pad border-t border-border bg-background">
      <div className="container-x">
        <SectionHeading
          eyebrow="Services"
          title={<span id="services-title">Built end to end. Done right, not just fast.</span>}
          lead="Six service lines, one delivery standard: clear scope, quality gates, documented handover."
          action={
            <Button asChild variant="outline">
              <Link to="/services">
                All services <ArrowRight />
              </Link>
            </Button>
          }
        />
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map((s, i) => (
            <Reveal as="li" key={s.slug} delay={(i % 3) * 0.08}>
              <ServiceCard service={s} />
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}
