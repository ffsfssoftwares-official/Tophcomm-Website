import type { ReactNode } from "react";
import { Breadcrumbs, type Crumb } from "@/components/Breadcrumbs";
import { cn } from "@/lib/utils";

interface PageHeaderProps {
  eyebrow?: string;
  title: ReactNode;
  lead?: ReactNode;
  crumbs?: Crumb[];
  children?: ReactNode;
  className?: string;
}

/** Shared page hero for inner pages: breadcrumb, eyebrow, display title and lead. */
export function PageHeader({ eyebrow, title, lead, crumbs = [], children, className }: PageHeaderProps) {
  return (
    <header className={cn("relative overflow-hidden border-b border-border bg-hero-bg pb-14 pt-32 md:pb-20 md:pt-40", className)}>
      <div className="grid-bg pointer-events-none absolute inset-0 opacity-70" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-primary/10 blur-[120px]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -left-24 bottom-0 h-72 w-72 rounded-full bg-brand-blue/10 blur-[110px]"
        aria-hidden="true"
      />
      <div className="container-x relative">
        {crumbs.length > 0 && <Breadcrumbs items={crumbs} />}
        {eyebrow && <p className="eyebrow mb-4 animate-fade-up opacity-0" style={{ animationDelay: "0.1s" }}>{eyebrow}</p>}
        <h1
          className="h-display max-w-4xl animate-fade-up text-[clamp(2.25rem,5.5vw,4.25rem)] opacity-0"
          style={{ animationDelay: "0.2s" }}
        >
          {title}
        </h1>
        {lead && (
          <p
            className="mt-5 max-w-2xl animate-fade-up text-[clamp(1rem,1.6vw,1.25rem)] font-light leading-relaxed text-muted-foreground opacity-0"
            style={{ animationDelay: "0.35s" }}
          >
            {lead}
          </p>
        )}
        {children && (
          <div className="mt-8 animate-fade-up opacity-0" style={{ animationDelay: "0.5s" }}>
            {children}
          </div>
        )}
      </div>
    </header>
  );
}
