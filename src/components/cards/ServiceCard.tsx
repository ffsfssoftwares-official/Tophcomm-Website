import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import type { Service } from "@/data/services";
import { Icon } from "@/components/Icon";
import { Badge } from "@/components/ui/form-controls";

const TONE = { Telecom: "blue", Software: "green", Advisory: "orange" } as const;

export function ServiceCard({ service }: { service: Service }) {
  return (
    <Link
      to={`/services/${service.slug}`}
      className="glass-card group relative flex h-full flex-col p-6 transition-all duration-300 hover:-translate-y-1 hover:border-primary/40"
    >
      <div className="mb-5 flex items-start justify-between">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-lg border border-border bg-secondary text-primary transition-colors group-hover:border-primary/40">
          <Icon name={service.icon} className="h-6 w-6" />
        </span>
        <Badge tone={TONE[service.category]}>{service.category}</Badge>
      </div>
      <h3 className="text-lg font-semibold tracking-tight text-foreground">{service.title}</h3>
      <p className="mt-2 flex-1 text-sm font-light leading-relaxed text-muted-foreground">{service.summary}</p>
      <span className="mt-6 inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-widest text-primary">
        Learn more
        <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
      </span>
    </Link>
  );
}
