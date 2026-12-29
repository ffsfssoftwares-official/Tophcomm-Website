import { useEffect, useRef, useState } from "react";
import { CLIENT_LOGOS, METRICS, TESTIMONIALS, type Metric } from "@/data/proof";
import { Reveal } from "@/components/Reveal";
import { CONTENT_FLAGS } from "@/config";

function Counter({ metric }: { metric: Metric }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [value, setValue] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setValue(metric.value);
      return;
    }
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const dur = 1400;
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / dur);
        setValue(Math.round(metric.value * (1 - Math.pow(1 - t, 3))));
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [metric.value]);

  return (
    <span ref={ref} aria-label={`${metric.value}${metric.suffix ?? ""}`}>
      {value}
      {metric.suffix}
    </span>
  );
}

/** Renders only when its flag is on AND real content exists. */
export function OptionalProof() {
  const showMetrics = CONTENT_FLAGS.showMetrics && METRICS.length > 0;
  const showLogos = CONTENT_FLAGS.showClientLogos && CLIENT_LOGOS.length > 0;
  const showTestimonials = CONTENT_FLAGS.showTestimonials && TESTIMONIALS.length > 0;
  if (!showMetrics && !showLogos && !showTestimonials) return null;

  return (
    <section aria-label="Proof" className="section-pad border-t border-border bg-background">
      <div className="container-x space-y-20">
        {showLogos && (
          <Reveal>
            <p className="eyebrow mb-6 text-center">Trusted by</p>
            <ul className="flex flex-wrap items-center justify-center gap-x-12 gap-y-6">
              {CLIENT_LOGOS.map((l) => (
                <li key={l.name}>
                  <img src={l.src} alt={l.name} width={l.width} height={l.height} loading="lazy" className="h-9 w-auto opacity-70 grayscale transition hover:opacity-100 hover:grayscale-0" />
                </li>
              ))}
            </ul>
          </Reveal>
        )}
        {showMetrics && (
          <ul className="grid gap-8 text-center sm:grid-cols-2 lg:grid-cols-4">
            {METRICS.map((m) => (
              <li key={m.label}>
                <p className="h-display text-5xl text-primary">
                  <Counter metric={m} />
                </p>
                <p className="mt-2 text-sm font-light uppercase tracking-widest text-muted-foreground">{m.label}</p>
              </li>
            ))}
          </ul>
        )}
        {showTestimonials && (
          <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {TESTIMONIALS.map((t) => (
              <li key={t.name} className="glass-card p-6">
                <blockquote className="text-base font-light leading-relaxed text-foreground/90">&ldquo;{t.quote}&rdquo;</blockquote>
                <figcaption className="mt-5 text-sm">
                  <span className="font-semibold text-foreground">{t.name}</span>
                  <span className="block text-xs font-light text-muted-foreground">
                    {t.role}, {t.company}
                  </span>
                </figcaption>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
