import { Star } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useReviews } from "@/lib/reviews";

/**
 * Small edge tab with the average rating. It appears only when the console switches are on and at least one
 * review is approved, so a new site never shows an empty "0 reviews" badge.
 */
export function RatingsTab() {
  const { pathname } = useLocation();
  const { data } = useReviews();
  if (!data.pageEnabled || !data.tabEnabled || data.count < 1) return null;
  if (pathname.startsWith("/review") || pathname.startsWith("/console")) return null;
  return (
    <Link
      to="/reviews"
      data-testid="ratings-tab"
      aria-label={`Rated ${data.average} out of 5 from ${data.count} ${data.count === 1 ? "review" : "reviews"}. Read the reviews`}
      className="fixed right-0 top-1/2 z-30 flex -translate-y-1/2 items-center gap-1.5 rounded-l-2xl border border-r-0 border-border bg-card/80 py-2.5 pl-3 pr-2.5 text-sm font-medium text-foreground shadow-lg backdrop-blur-md transition-transform hover:-translate-x-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <Star className="h-4 w-4 fill-primary text-primary" aria-hidden="true" />
      <span>{data.average.toFixed(1)}</span>
      <span className="text-xs font-light text-muted-foreground">({data.count})</span>
    </Link>
  );
}
