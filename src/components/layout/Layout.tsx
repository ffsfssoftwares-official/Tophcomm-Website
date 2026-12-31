import { Suspense, lazy, useEffect, useRef } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { SearchDialog } from "@/components/SearchDialog";
import { BookingDialog } from "@/components/BookingDialog";
import { CompareBar } from "@/components/CompareBar";
import { ConsentBanner } from "@/components/ConsentBanner";
import { PrivacyChoices } from "@/components/PrivacyChoices";
import { AnnouncementBar } from "@/components/AnnouncementBar";
import { DesignSwitcher } from "@/components/DesignSwitcher";
import { RatingsTab } from "@/components/RatingsTab";
import { Skeleton } from "@/components/ui/form-controls";
import { RouteErrorBoundary } from "@/components/RouteErrorBoundary";
import { useFeatures } from "@/lib/features";
import { startTracking, trackRoute } from "@/lib/track";

const ChatWidget = lazy(() => import("@/components/ChatWidget"));

/** Visit tracking (cookieless, first-party) and the AI assistant. Both are switched on and off in the console. */
function Insights() {
  const { pathname } = useLocation();
  const features = useFeatures();
  useEffect(() => { startTracking(); }, []);
  useEffect(() => { trackRoute(pathname); }, [pathname]);
  if (!features?.chat) return null;
  return (
    <Suspense fallback={null}>
      <ChatWidget config={features.chat} />
    </Suspense>
  );
}

function RouteFallback() {
  return (
    <div className="container-x min-h-screen space-y-6 pb-24 pt-40" role="status" aria-label="Loading page">
      <Skeleton className="h-4 w-32" />
      <Skeleton className="h-16 w-full max-w-3xl" />
      <Skeleton className="h-6 w-full max-w-xl" />
      <div className="grid gap-4 pt-10 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-44" />
        ))}
      </div>
    </div>
  );
}

/** Scroll to top (or to #hash) on navigation and move focus to main for keyboard/screen-reader users. */
function ScrollManager() {
  const { pathname, hash } = useLocation();
  const first = useRef(true);

  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
    }
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    if (!first.current) document.getElementById("main")?.focus({ preventScroll: true });
    first.current = false;
  }, [pathname, hash]);

  return null;
}

export function Layout() {
  const { pathname } = useLocation();
  return (
    <div className="min-h-screen bg-hero-bg">
      <a href="#main" className="skip-link">
        Skip to main content
      </a>
      <AnnouncementBar />
      <Navbar />
      <main id="main" tabIndex={-1} className="outline-none">
        <RouteErrorBoundary resetKey={pathname}>
          <Suspense fallback={<RouteFallback />}>
            <Outlet />
          </Suspense>
        </RouteErrorBoundary>
      </main>
      <Footer />
      <SearchDialog />
      <BookingDialog />
      <CompareBar />
      <ConsentBanner />
      <PrivacyChoices />
      <DesignSwitcher />
      <RatingsTab />
      <ScrollManager />
      <Insights />
    </div>
  );
}
