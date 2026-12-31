import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { SITE, SPLINE_SCENE_URL } from "@/config";
import { useUI } from "@/context/UIContext";
import { getConfig } from "@/lib/site-config";
import { getPrefs } from "@/lib/prefs";

// Lazy-loaded so the 3D runtime never blocks first paint.
const Spline = lazy(() => import("@splinetool/react-spline"));

interface SplineApp {
  stop?: () => void;
  play?: () => void;
}

/** Falls back to the static poster if the 3D scene fails to load (offline, blocked, WebGL unavailable). */
class SceneBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function canRender3D(): boolean {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
    deviceMemory?: number;
  };
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const small = window.innerWidth < 768;
  const saveData = nav.connection?.saveData === true || /(^|-)2g$/.test(nav.connection?.effectiveType ?? "");
  const lowPower = (nav.deviceMemory ?? 8) <= 2 || (nav.hardwareConcurrency ?? 8) <= 2;
  return !reduced && !small && !saveData && !lowPower;
}

function PosterBackground() {
  return (
    <picture>
      <source media="(max-width: 767px)" srcSet="/brand/hero-poster-portrait.webp" />
      <img
        src="/brand/hero-poster.webp"
        alt=""
        width={1920}
        height={1080}
        className="absolute inset-0 h-full w-full object-cover"
        fetchPriority="high"
        decoding="async"
      />
    </picture>
  );
}

export function HeroSection() {
  const heroScene = getConfig().hero.splineUrl || SPLINE_SCENE_URL;
  const navigate = useNavigate();
  const { setBookingOpen } = useUI();
  const [render3D, setRender3D] = useState(false);
  const sectionRef = useRef<HTMLElement | null>(null);
  const appRef = useRef<SplineApp | null>(null);

  useEffect(() => {
    // A visitor can turn the 3D scene off in Privacy choices; then the still picture stays and Spline is never contacted.
    const sync = () => setRender3D(canRender3D() && getPrefs().scene);
    sync();
    window.addEventListener("tophcomm-prefs", sync);
    return () => window.removeEventListener("tophcomm-prefs", sync);
  }, []);

  // Pause the 3D render loop when the hero is off-screen or the tab is hidden.
  useEffect(() => {
    if (!render3D || !sectionRef.current) return;
    let inView = true;
    const sync = () => {
      try {
        if (inView && !document.hidden) appRef.current?.play?.();
        else appRef.current?.stop?.();
      } catch {
        /* runtime not ready yet */
      }
    };
    const io = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        sync();
      },
      { threshold: 0.05 },
    );
    io.observe(sectionRef.current);
    document.addEventListener("visibilitychange", sync);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [render3D]);

  return (
    <section ref={sectionRef} aria-labelledby="hero-title" data-theme="dark" className="relative flex min-h-screen items-end overflow-hidden bg-hero-bg">
      <div className="absolute inset-0">
        {/* Always-present base layer: stable LCP image, and the visible fallback if 3D never loads. */}
        <PosterBackground />
        {render3D && (
          <SceneBoundary fallback={null}>
            <Suspense fallback={<div className="absolute inset-0 bg-transparent" />}>
              <div className="absolute inset-0">
                <Spline
                  scene={heroScene}
                  className="h-full w-full"
                  onLoad={(app) => {
                    appRef.current = app as unknown as SplineApp;
                  }}
                />
              </div>
            </Suspense>
          </SceneBoundary>
        )}
      </div>

      {/* Dark overlay keeps text legible over the 3D scene */}
      <div className="pointer-events-none absolute inset-0 z-[1] bg-black/30" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-40 bg-gradient-to-t from-hero-bg to-transparent" />

      <div className="pointer-events-none relative z-10 w-full max-w-[90%] px-6 pb-10 pt-32 sm:max-w-md md:px-10 md:pb-10 lg:max-w-2xl">
        <h1
          id="hero-title"
          className="mb-2 animate-fade-up text-[clamp(3rem,8vw,6rem)] font-bold uppercase leading-[1.05] tracking-[-0.05em] text-foreground opacity-0 md:mb-4"
          style={{ animationDelay: "0.2s" }}
        >
          TOPHCOMM<span className="text-primary"> SYSTEMS</span>
        </h1>

        <p
          className="mb-3 animate-fade-up text-[clamp(1.125rem,2.5vw,1.875rem)] font-light text-foreground/80 opacity-0 md:mb-6"
          style={{ animationDelay: "0.4s" }}
        >
          Integrated innovation. Smart solutions.
        </p>

        <p
          className="mb-4 animate-fade-up text-[clamp(0.875rem,1.5vw,1.25rem)] font-light text-muted-foreground opacity-0 md:mb-8"
          style={{ animationDelay: "0.55s" }}
        >
          {SITE.description}
        </p>

        <div className="flex animate-fade-up flex-wrap gap-3 font-bold opacity-0" style={{ animationDelay: "0.7s" }}>
          <button
            type="button"
            onClick={() => navigate("/products")}
            className="pointer-events-auto cursor-pointer rounded-sm bg-foreground px-6 py-3 text-sm text-background transition-all hover:bg-ok hover:text-ok-foreground active:scale-[0.97] md:px-8 md:py-4"
          >
            Explore Products
          </button>
          <button
            type="button"
            onClick={() => setBookingOpen(true)}
            className="pointer-events-auto cursor-pointer rounded-sm bg-foreground/90 px-6 py-3 text-sm text-background transition-all hover:bg-ok hover:text-ok-foreground active:scale-[0.97] md:px-8 md:py-4"
          >
            Book a Call
          </button>
        </div>

        <p className="mt-4 animate-fade-up text-xs font-light text-muted-foreground/60 opacity-0 md:mt-6" style={{ animationDelay: "0.85s" }}>
          Telecom infrastructure. Enterprise software. Built in the Philippines, delivered globally.
        </p>
      </div>
    </section>
  );
}
