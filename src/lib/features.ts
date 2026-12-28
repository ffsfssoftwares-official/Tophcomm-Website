import { useEffect, useState } from "react";
import { ENV } from "@/config";

export interface ChatFeature { name: string; greeting: string; prompts: string[] }
export interface Features { analytics: boolean; chat: ChatFeature | null; booking: boolean }
const OFF: Features = { analytics: false, chat: null, booking: false };

let pending: Promise<Features> | null = null;

const clip = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");

/** Asks the Worker which features are switched on (set in the console). Cached for the page lifetime. Any failure means "off". */
export function loadFeatures(): Promise<Features> {
  if (pending) return pending;
  pending = (async () => {
    if (!ENV.formsEndpoint) return OFF;
    try {
      const res = await fetch(`${ENV.formsEndpoint}/api/features`, { mode: "cors", credentials: "omit" });
      if (!res.ok) return OFF;
      const j = await res.json();
      const c = j?.chat;
      return {
        analytics: j?.analytics === true,
        booking: j?.booking === true,
        chat: c && typeof c === "object" ? {
          name: clip(c.name, 30) || "Toph",
          greeting: clip(c.greeting, 300),
          prompts: Array.isArray(c.prompts) ? c.prompts.filter((p: unknown): p is string => typeof p === "string").slice(0, 4).map((p: string) => p.slice(0, 80)) : [],
        } : null,
      };
    } catch {
      return OFF;
    }
  })();
  return pending;
}

/** Loads the feature flags once the browser is idle, so they never compete with the first paint. */
export function useFeatures(): Features | null {
  const [f, setF] = useState<Features | null>(null);
  useEffect(() => {
    let live = true;
    const run = () => { void loadFeatures().then((x) => { if (live) setF(x); }); };
    const hasIdle = typeof window.requestIdleCallback === "function";
    const id = hasIdle ? window.requestIdleCallback(run, { timeout: 3000 }) : window.setTimeout(run, 1500);
    return () => { live = false; if (hasIdle) window.cancelIdleCallback(id); else window.clearTimeout(id); };
  }, []);
  return f;
}
