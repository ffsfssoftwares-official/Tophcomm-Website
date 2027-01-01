import { ENV } from "@/config";

/**
 * Visitor analytics, in two tiers:
 *  1. Cloudflare Web Analytics: cookie-less, no personal data, no consent needed. Runs when a token is set.
 *  2. Google Analytics 4: optional, loads ONLY after the visitor accepts, and never when the browser sends
 *     Global Privacy Control or Do Not Track. Consent Mode starts denied. IP addresses are not logged by GA4.
 * Neither runs inside the console.
 */
const CONSENT_KEY = "tophcomm-analytics-consent";
export type Consent = "granted" | "denied" | null;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const inConsole = (): boolean => location.pathname.startsWith("/console");

export function privacySignal(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean; doNotTrack?: string };
  return nav.globalPrivacyControl === true || nav.doNotTrack === "1" || (window as unknown as { doNotTrack?: string }).doNotTrack === "1";
}

export const analyticsOptional = (): boolean => Boolean(ENV.ga4Id) && !privacySignal();

export function getConsent(): Consent {
  if (privacySignal()) return "denied";
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return null;
  }
}

export function setConsent(value: "granted" | "denied"): void {
  try {
    localStorage.setItem(CONSENT_KEY, value);
  } catch {
    /* storage can be blocked; the choice then lasts for this visit only */
  }
  if (value === "granted") loadGa4();
  else {
    window.gtag?.("consent", "update", { analytics_storage: "denied" });
  }
  window.dispatchEvent(new Event("tophcomm-consent"));
}

export function initAnalytics(): void {
  if (inConsole()) return;
  if (ENV.analyticsToken && !document.getElementById("cf-beacon")) {
    const script = document.createElement("script");
    script.id = "cf-beacon";
    script.defer = true;
    script.src = "https://static.cloudflareinsights.com/beacon.min.js";
    script.setAttribute("data-cf-beacon", JSON.stringify({ token: ENV.analyticsToken }));
    document.head.appendChild(script);
  }
  if (getConsent() === "granted") loadGa4();
}

let ga4Loaded = false;
function loadGa4(): void {
  if (!ENV.ga4Id || ga4Loaded || privacySignal() || inConsole()) return;
  ga4Loaded = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    (window.dataLayer as unknown[]).push(arguments);
  };
  window.gtag("consent", "default", { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
  window.gtag("js", new Date());
  window.gtag("consent", "update", { analytics_storage: "granted" });
  window.gtag("config", ENV.ga4Id, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ENV.ga4Id)}`;
  document.head.appendChild(s);
  trackPageView();
}

/** Call on every route change. Does nothing unless the visitor consented. */
export function trackPageView(): void {
  if (!ga4Loaded || getConsent() !== "granted" || inConsole()) return;
  window.gtag?.("event", "page_view", { page_path: location.pathname, page_title: document.title });
}
