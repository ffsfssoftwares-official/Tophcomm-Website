import { ExternalLink, MessageSquareQuote } from "lucide-react";
import { Link } from "react-router-dom";
import { Seo } from "@/components/Seo";
import { PageHeader } from "@/components/PageHeader";
import { Reveal } from "@/components/Reveal";
import { Stars } from "@/components/Stars";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/form-controls";
import { useReviews } from "@/lib/reviews";
import { breadcrumbLd } from "@/lib/seo";

/** Every review here was written by a client through a personal link and approved by an administrator. Nothing is invented. */
export default function Reviews() {
  const { data, loading } = useReviews();
  const live = data.pageEnabled;

  return (
    <>
      <Seo
        title="Client reviews"
        description="What clients say about working with Tophcomm Systems and FS Softwares. Every review is written by the client and approved before it is shown."
        path="/reviews"
        jsonLd={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "Client reviews", path: "/reviews" }])]}
      />
      <PageHeader
        title="Client reviews"
        lead="Written by the people we have worked with. Each review comes from a personal link we send, and our team approves it before it appears here."
        crumbs={[{ label: "Client reviews" }]}
      />

      <section className="container-x pb-24" aria-live="polite">
        {loading && (
          <div className="grid gap-4 md:grid-cols-2" role="status" aria-label="Loading reviews">
            <Skeleton className="h-48" />
            <Skeleton className="h-48" />
          </div>
        )}

        {!loading && !live && (
          <div className="glass-card max-w-2xl p-8">
            <h2 className="text-xl font-semibold text-foreground">Reviews are not shown right now</h2>
            <p className="mt-2 font-light text-muted-foreground">
              This page is switched off for the moment. You can still tell us about your project or book a call.
            </p>
            <Button asChild className="mt-5"><Link to="/contact">Contact us</Link></Button>
          </div>
        )}

        {!loading && live && data.count === 0 && (
          <div className="glass-card flex max-w-2xl flex-col items-start gap-3 p-8">
            <MessageSquareQuote className="h-8 w-8 text-primary" aria-hidden="true" />
            <h2 className="text-xl font-semibold text-foreground">The first reviews are on their way</h2>
            <p className="font-light text-muted-foreground">
              We ask clients for a review when an engagement ends, and we publish only what they write. Want to know how we work before you decide?
            </p>
            <Button asChild variant="outline"><Link to="/projects">See how we run engagements</Link></Button>
          </div>
        )}

        {!loading && live && data.count > 0 && (
          <div className="grid gap-8 lg:grid-cols-[18rem_1fr]">
            <Reveal>
              <aside className="glass-card h-fit p-6" aria-label="Rating summary">
                <p className="text-5xl font-semibold tracking-tight text-foreground">{data.average.toFixed(1)}</p>
                <Stars value={data.average} size="h-5 w-5" className="mt-2" />
                <p className="mt-2 text-sm font-light text-muted-foreground">
                  From {data.count} {data.count === 1 ? "review" : "reviews"}
                </p>
                <ul className="mt-5 space-y-2" aria-label="Reviews by star rating">
                  {[5, 4, 3, 2, 1].map((n) => {
                    const c = data.distribution[n - 1] ?? 0;
                    const pct = data.count ? Math.round((c / data.count) * 100) : 0;
                    return (
                      <li key={n} className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="w-10 shrink-0">{n} star</span>
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                          <span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                        </span>
                        <span className="w-6 shrink-0 text-right tabular-nums">{c}</span>
                      </li>
                    );
                  })}
                </ul>

                {data.links.length > 0 && (
                  <div className="mt-6 border-t border-border pt-4">
                    <p className="text-sm font-medium text-foreground">Find us on</p>
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {data.links.map((l) => (
                        <li key={l.url}>
                          <a
                            href={l.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs text-foreground transition-colors hover:border-primary hover:text-primary"
                          >
                            {l.label}
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            <span className="sr-only">(opens in a new tab)</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </aside>
            </Reveal>

            <ul className="grid gap-4 md:grid-cols-2" aria-label="Client reviews">
              {data.reviews.map((r) => (
                <li key={r.id}>
                  <article className="glass-card flex h-full flex-col gap-3 p-6">
                    <Stars value={r.rating} />
                    <p className="font-light leading-relaxed text-foreground">{r.text}</p>
                    <footer className="mt-auto pt-2 text-sm">
                      <p className="font-medium text-foreground">{r.name}</p>
                      <p className="font-light text-muted-foreground">
                        {[r.role, r.company].filter(Boolean).join(", ") || (r.kind === "company" ? "Client company" : "Client")}
                      </p>
                      {r.sourceUrl && (
                        <a
                          href={r.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex items-center gap-1 text-xs text-primary underline underline-offset-4"
                        >
                          Also posted on {r.sourceLabel || "another site"}
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          <span className="sr-only">(opens in a new tab)</span>
                        </a>
                      )}
                    </footer>
                  </article>
                </li>
              ))}
            </ul>
          </div>
        )}

        {!loading && live && (
          <p className="mt-10 max-w-2xl text-sm font-light text-muted-foreground">
            Worked with us and want to add a review? Ask your contact for your personal review link, or{" "}
            <Link to="/contact" className="text-primary underline underline-offset-4">send us a message</Link>.
          </p>
        )}
      </section>
    </>
  );
}
