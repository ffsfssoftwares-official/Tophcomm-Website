import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays } from "lucide-react";
import { useUI } from "@/context/UIContext";
import { Reveal } from "@/components/Reveal";
import { Button } from "@/components/ui/button";

interface CtaBandProps {
  title?: string;
  text?: string;
}

export function CtaBand({
  title = "Let's build something that performs.",
  text = "Tell us about your project. We respond within one business day with next steps.",
}: CtaBandProps) {
  const { setBookingOpen } = useUI();
  return (
    <section aria-label="Get in touch" className="relative overflow-hidden border-t border-border bg-background py-20 md:py-28">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,hsl(var(--primary)/0.12),transparent_60%)]" aria-hidden="true" />
      <div className="grid-bg pointer-events-none absolute inset-0 opacity-50" aria-hidden="true" />
      <Reveal className="container-x relative text-center">
        <h2 className="h-display mx-auto max-w-3xl text-[clamp(2rem,5vw,3.75rem)]">{title}</h2>
        <p className="mx-auto mt-5 max-w-xl text-base font-light text-muted-foreground md:text-lg">{text}</p>
        <div className="mt-9 flex flex-wrap items-center justify-center gap-3 font-bold">
          <Button asChild size="xl" variant="hero">
            <Link to="/get-quote">
              Get a quote <ArrowRight />
            </Link>
          </Button>
          <Button size="xl" variant="heroOutline" onClick={() => setBookingOpen(true)}>
            <CalendarDays /> Book a call
          </Button>
        </div>
      </Reveal>
    </section>
  );
}
