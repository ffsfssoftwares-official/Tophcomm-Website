import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { analyticsOptional, getConsent, setConsent, trackPageView } from "@/lib/analytics";

/** Asks once for optional analytics. Shown only when GA4 is configured and the browser sends no privacy signal. */
export function ConsentBanner() {
  const [choice, setChoice] = useState(getConsent());
  const [reopened, setReopened] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    const sync = () => setChoice(getConsent());
    const reopen = () => setReopened(true);
    window.addEventListener("tophcomm-consent", sync);
    window.addEventListener("tophcomm-open-consent", reopen);
    return () => {
      window.removeEventListener("tophcomm-consent", sync);
      window.removeEventListener("tophcomm-open-consent", reopen);
    };
  }, []);

  useEffect(() => {
    trackPageView();
  }, [pathname]);

  if (!analyticsOptional() || pathname.startsWith("/console")) return null;
  if (choice !== null && !reopened) return null;

  const decide = (v: "granted" | "denied") => {
    setConsent(v);
    setReopened(false);
  };

  return (
    <section
      aria-label="Analytics choice"
      className="fixed inset-x-3 bottom-3 z-[90] mx-auto max-w-xl rounded-xl border border-border bg-card p-5 shadow-2xl sm:inset-x-auto sm:left-4"
    >
      <h2 className="text-sm font-semibold text-foreground">Help us improve the site?</h2>
      <p className="mt-2 text-sm font-light text-muted-foreground">
        With your permission we use Google Analytics to count visits and see which pages help. It never receives your name or email. You can change this any time from the footer.{" "}
        <Link to="/cookies" className="underline underline-offset-4 hover:text-foreground">Cookie notice</Link>
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button size="sm" onClick={() => decide("granted")}>Allow analytics</Button>
        <Button size="sm" variant="outline" onClick={() => decide("denied")}>No thanks</Button>
      </div>
    </section>
  );
}
