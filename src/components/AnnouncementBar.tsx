import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useLocation } from "react-router-dom";
import { getConfig } from "@/lib/site-config";

const KEY = "tophcomm-announcement-dismissed";
const tones = {
  info: "bg-secondary text-foreground",
  success: "bg-primary text-primary-foreground",
  warning: "bg-brand-orange text-black",
} as const;

/** Site-wide notice set in the console. Fixed above the navbar; dismissal lasts for the browser session and resets when the text changes. */
export function AnnouncementBar() {
  const { announcement: a } = getConfig();
  const { pathname } = useLocation();
  const ref = useRef<HTMLDivElement | null>(null);
  const [dismissed, setDismissed] = useState(() => {
    try { return sessionStorage.getItem(KEY) === a.text; } catch { return false; }
  });
  const show = a.enabled && !dismissed && !pathname.startsWith("/console");

  useEffect(() => {
    const root = document.documentElement;
    if (!show || !ref.current) { root.style.removeProperty("--announce-h"); return; }
    const el = ref.current;
    const set = () => root.style.setProperty("--announce-h", `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => { ro.disconnect(); root.style.removeProperty("--announce-h"); };
  }, [show]);

  if (!show) return null;
  return (
    <div ref={ref} role="region" aria-label="Site notice" className={`fixed inset-x-0 top-0 z-[60] flex items-center justify-center gap-3 px-10 py-2 text-center text-sm ${tones[a.tone]}`}>
      <p>
        {a.text}
        {a.url && (
          <>
            {" "}
            <a href={a.url} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-4">
              {a.linkLabel}<span className="sr-only"> (opens in a new tab)</span>
            </a>
          </>
        )}
      </p>
      <button
        type="button"
        aria-label="Dismiss notice"
        onClick={() => { try { sessionStorage.setItem(KEY, a.text); } catch { /* ignore */ } setDismissed(true); }}
        className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md hover:bg-black/10"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
