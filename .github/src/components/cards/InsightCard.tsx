import { Link } from "react-router-dom";
import { Clock } from "lucide-react";
import type { Insight } from "@/data/insights";
import { Badge } from "@/components/ui/form-controls";
import { formatDate } from "@/lib/utils";

export function InsightCard({ insight }: { insight: Insight }) {
  return (
    <article className="glass-card group relative flex h-full flex-col p-6 transition-all duration-300 hover:-translate-y-1 hover:border-primary/40">
      <div className="mb-4 flex flex-wrap gap-2">
        {insight.tags.map((t) => (
          <Badge key={t}>{t}</Badge>
        ))}
      </div>
      <h3 className="text-lg font-semibold leading-snug tracking-tight text-foreground">
        <Link to={`/insights/${insight.slug}`} className="after:absolute after:inset-0 after:content-['']">
          {insight.title}
        </Link>
      </h3>
      <p className="mt-3 flex-1 text-sm font-light leading-relaxed text-muted-foreground">{insight.excerpt}</p>
      <p className="mt-6 flex items-center gap-3 text-xs font-light text-muted-foreground">
        <time dateTime={insight.date}>{formatDate(insight.date)}</time>
        <span aria-hidden="true">·</span>
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3 w-3" aria-hidden="true" /> {insight.readMinutes} min read
        </span>
      </p>
    </article>
  );
}
