import { analyticsOptional } from "@/lib/analytics";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { FOOTER_GROUPS, SITE } from "@/config";
import { Logo } from "@/components/layout/Logo";
import { useDesign } from "@/context/DesignContext";
// The signup form pulls in the validation library, so it loads only when the footer is about to be seen.
const NewsletterForm = lazy(() => import("@/components/forms/NewsletterForm").then((m) => ({ default: m.NewsletterForm })));

export function Footer() {
  const { lab } = useDesign();
  const [armed, setArmed] = useState(false);
  const [near, setNear] = useState(false);
  const slot = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = slot.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: "600px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <footer className="border-t border-border bg-hero-bg">
      <div className="container-x py-16">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_2fr]">
          <div>
            <Logo />
            <p className="mt-5 max-w-sm text-sm font-light leading-relaxed text-muted-foreground">
              {SITE.tagline} Telecom infrastructure services and enterprise software, engineered end to end.
            </p>

            <div className="mt-6 flex items-center gap-3 rounded-lg border border-border bg-muted/40 p-3">
              <img
                src="/brand/fs-mark-128.webp"
                width={40}
                height={40}
                alt="FS Softwares emblem"
                className="h-10 w-10 rounded-full ring-1 ring-foreground/15"
                loading="lazy"
                decoding="async"
              />
              <div className="text-xs leading-snug">
                <p className="font-semibold tracking-wide text-foreground">
                  FS <span className="font-light text-muted-foreground">SOFTWARES</span>
                </p>
                <Link to="/products/fs-erp" className="text-muted-foreground underline-offset-4 transition-colors hover:text-primary hover:underline">
                  Construction &amp; Architectural Management ERP
                </Link>
              </div>
            </div>

            <div ref={slot} className="mt-8" onFocusCapture={() => setArmed(true)} onPointerEnter={() => setArmed(true)}>
              <p className="mb-3 text-xs font-medium uppercase tracking-widest text-foreground">Get updates</p>
              <div className="min-h-10">
                {near && (
                  <Suspense fallback={<div className="h-10 max-w-sm" aria-hidden="true" />}>
                    <NewsletterForm active={armed} />
                  </Suspense>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {FOOTER_GROUPS.map((group) => (
              <div key={group.title}>
                <h2 className="mb-4 text-xs font-medium uppercase tracking-[0.2em] text-foreground">{group.title}</h2>
                <ul className="space-y-3">
                  {group.links.map((l) => (
                    <li key={l.to}>
                      <Link to={l.to} className="text-sm font-light text-muted-foreground transition-colors hover:text-primary">
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-4 border-t border-border pt-6 text-xs font-light text-muted-foreground md:flex-row md:items-center md:justify-between">
          <p>© {SITE.year} {SITE.legalName}. Products by {SITE.legalCredit}. All rights reserved.</p>
          <ul className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {lab && (
              <li>
                <Link to="/design-lab" className="transition-colors hover:text-foreground">
                  Design lab
                </Link>
              </li>
            )}
            <li>
              <a href={`mailto:${SITE.emails.hello}`} className="transition-colors hover:text-foreground">
                {SITE.emails.hello}
              </a>
            </li>
            <li>
              <a href="/.well-known/security.txt" className="transition-colors hover:text-foreground">
                security.txt
              </a>
            </li>
            <li>
              <Link to="/security" className="transition-colors hover:text-foreground">
                Report a vulnerability
              </Link>
            </li>
            <li>
              <button type="button" onClick={() => window.dispatchEvent(new Event("tophcomm-open-privacy"))} className="transition-colors hover:text-foreground">
                Privacy choices
              </button>
            </li>
            {analyticsOptional() && (
              <li>
                <button type="button" onClick={() => window.dispatchEvent(new Event("tophcomm-open-consent"))} className="transition-colors hover:text-foreground">
                  Analytics settings
                </button>
              </li>
            )}
            {SITE.socials.map((s) => (
              <li key={s.href}>
                <a href={s.href} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-foreground">
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}
