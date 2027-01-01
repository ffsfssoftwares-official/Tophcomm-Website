import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, Home, Search } from "lucide-react";
import { Seo } from "@/components/Seo";
import { Button } from "@/components/ui/button";
import { useUI } from "@/context/UIContext";
import { track } from "@/lib/track";

export default function NotFound() {
  const { setSearchOpen } = useUI();
  const { pathname } = useLocation();
  useEffect(() => { track("not_found", pathname.slice(0, 60)); }, [pathname]);
  return (
    <section className="relative flex min-h-screen items-center overflow-hidden bg-hero-bg pt-24">
      <Seo title="Page not found" path="/404" noindex />
      <div className="grid-bg pointer-events-none absolute inset-0 opacity-70" aria-hidden="true" />
      <div className="pointer-events-none absolute left-1/2 top-1/3 h-80 w-80 -translate-x-1/2 rounded-full bg-primary/10 blur-[120px]" aria-hidden="true" />
      <div className="container-x relative text-center">
        <p className="eyebrow mb-4">Error 404</p>
        <h1 className="h-display text-[clamp(4rem,14vw,10rem)]">
          4<span className="text-primary">0</span>4
        </h1>
        <p className="mx-auto mt-4 max-w-md text-lg font-light text-muted-foreground">
          This page is not part of our network. It may have moved, or the address may be mistyped.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3 font-bold">
          <Button asChild size="xl" variant="hero">
            <Link to="/">
              <Home /> Back to home
            </Link>
          </Button>
          <Button size="xl" variant="heroOutline" onClick={() => setSearchOpen(true)}>
            <Search /> Search the site
          </Button>
        </div>
        <p className="mt-8 text-sm font-light text-muted-foreground">
          Or explore{" "}
          <Link to="/services" className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline">
            services <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>{" "}
          and{" "}
          <Link to="/products" className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline">
            products <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </p>
      </div>
    </section>
  );
}
