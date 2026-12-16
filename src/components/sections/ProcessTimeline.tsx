import { ENGAGEMENT_MODEL } from "@/data/projects";
import { Reveal } from "@/components/Reveal";
import { SectionHeading } from "@/components/sections/SectionHeading";

export function ProcessTimeline() {
  return (
    <section aria-labelledby="process-title" className="section-pad border-t border-border bg-hero-bg">
      <div className="container-x">
        <SectionHeading
          eyebrow="How we work"
          title={<span id="process-title">Discover. Design. Deploy. Support.</span>}
          lead="A repeatable engagement model with quality gates at every stage, so you always know where you stand."
        />
        <ol className="relative grid gap-6 md:grid-cols-4">
          <div className="pointer-events-none absolute left-0 right-0 top-6 hidden h-px bg-gradient-to-r from-brand-blue via-primary to-brand-orange opacity-40 md:block" aria-hidden="true" />
          {ENGAGEMENT_MODEL.map((s, i) => (
            <Reveal as="li" key={s.step} delay={i * 0.1} className="relative">
              <span className="relative z-10 mb-5 inline-flex h-12 w-12 items-center justify-center rounded-full border border-primary/40 bg-background text-sm font-bold text-primary">
                {s.step}
              </span>
              <h3 className="text-lg font-semibold text-foreground">{s.title}</h3>
              <p className="mt-2 text-sm font-light leading-relaxed text-muted-foreground">{s.text}</p>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}
