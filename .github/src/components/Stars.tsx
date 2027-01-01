import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

/** Read-only star row. The visible stars are decorative; the label carries the value. */
export function Stars({ value, className, size = "h-4 w-4" }: { value: number; className?: string; size?: string }) {
  const full = Math.round(value * 2) / 2;
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden="true"
          className={cn(size, n <= full ? "fill-primary text-primary" : n - 0.5 === full ? "fill-primary/40 text-primary" : "text-muted-foreground/40")}
        />
      ))}
    </span>
  );
}
