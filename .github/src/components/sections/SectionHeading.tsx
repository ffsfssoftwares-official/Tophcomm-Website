import type { ReactNode } from "react";
import { Reveal } from "@/components/Reveal";
import { cn } from "@/lib/utils";

interface SectionHeadingProps {
  eyebrow: string;
  title: ReactNode;
  lead?: ReactNode;
  align?: "left" | "center";
  action?: ReactNode;
}

export function SectionHeading({ eyebrow, title, lead, align = "left", action }: SectionHeadingProps) {
  return (
    <div className={cn("mb-12 flex flex-col gap-6 md:mb-14 md:flex-row md:items-end md:justify-between", align === "center" && "items-center text-center md:flex-col md:items-center")}>
      <Reveal className={cn("max-w-2xl", align === "center" && "mx-auto")}>
        <p className="eyebrow mb-3">{eyebrow}</p>
        <h2 className="h-display text-[clamp(1.875rem,4vw,3rem)]">{title}</h2>
        {lead && <p className="mt-4 text-base font-light leading-relaxed text-muted-foreground md:text-lg">{lead}</p>}
      </Reveal>
      {action && <Reveal delay={0.1}>{action}</Reveal>}
    </div>
  );
}
