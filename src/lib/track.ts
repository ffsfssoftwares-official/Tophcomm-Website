/**
 * First-party visit tracking. Cookieless: nothing is written to the browser (no cookie, no localStorage, no sessionStorage, no fingerprint).
 * It sends small beacons to our own Worker, which turns them into aggregate counts. It does nothing when the visitor sends Do Not Track or
 * Global Privacy Control, inside the console, or when analytics is switched off in the console.
 */
import { ENV } from "@/config";
import { privacySignal } from "@/lib/analytics";
import { loadFeatures } from "@/lib/features";
import { getPrefs } from "@/lib/prefs";

let enabled = false;
let featureOn = false; // the console switch
let started = false;
let latest = "";
let current = "";
let firstPage = true;
let decided = false; // the console switch and the visitor's choices are known
const early: Array<[string, string]> = []; // events raised before that (a missing page is reported while the app is still starting)
let activeMs = 0;
let visibleSince = 0;
let maxScroll = 0;

const inConsole = () => location.pathname.startsWith("/console");

function send(payload: Record<string, unknown>): void {
  if (!enabled) return; // also covers a visitor who opts out part-way through a visit
  try {
    const body = JSON.stringify({ ...payload, sw: window.innerWidth, l: navigator.language });
    const url = `${ENV.formsEndpoint}/api/collect`;
    if (navigator.sendBeacon && navigator.sendBeacon(url, new Blob([body], { type: "text/plain" }))) return;
    void fetch(url, { method: "POST", body, keepalive: true, mode: "cors", credentials: "include", headers: { "Content-Type": "text/plain" } }).catch(() => undefined);
  } catch { /* tracking must never break the page */ }
}

function flushEnd(): void {
  if (!current) return;
  const now = performance.now();
  if (visibleSince) { activeMs += now - visibleSince; visibleSince = document.visibilityState === "visible" ? now : 0; }
  const secs = Math.round(activeMs / 1000);
  if (secs > 0 || maxScroll > 0) send({ t: "end", p: current, s: secs, g: maxScroll });
  activeMs = 0;
}

function pageView(path: string): void {
  flushEnd();
  current = path;
  maxScroll = 0; activeMs = 0;
  visibleSince = document.visibilityState === "visible" ? performance.now() : 0;
  const payload: Record<string, unknown> = { t: "pv", p: path };
  if (firstPage) {
    // Only the first page of a visit has an external referrer and campaign tags; later pages are in-site navigation.
    const q = new URLSearchParams(location.search);
    payload.e = 1;
    payload.r = document.referrer;
    payload.u = { s: q.get("utm_source") ?? "", m: q.get("utm_medium") ?? "", c: q.get("utm_campaign") ?? "" };
    firstPage = false;
  }
  send(payload);
}

/** A named event: for example track("form_submit", "quote"). Names are lower case letters, digits, _ . - (max 40). */
export function track(name: string, label = ""): void {
  if (inConsole()) return;
  if (!enabled) {
    // Child components run their effects before the app has asked the Worker whether counting is on. Hold a few events until it is known.
    if (!decided && early.length < 10) early.push([name, label]);
    return;
  }
  send({ t: "ev", p: current || location.pathname, n: name, b: label });
}

const EXT = /\.(exe|msi|zip|dmg|pdf|7z)$/i;
function onClick(e: MouseEvent): void {
  const target = e.target as Element | null;
  const tagged = target?.closest?.("[data-track]") as HTMLElement | null;
  if (tagged) track(tagged.dataset.track ?? "", tagged.dataset.trackLabel ?? "");
  const a = target?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!a) return;
  const href = a.getAttribute("href") ?? "";
  if (href.startsWith("mailto:")) return track("email_click");
  if (href.startsWith("tel:")) return track("phone_click");
  try {
    const u = new URL(a.href, location.href);
    if (a.hasAttribute("download") || EXT.test(u.pathname)) return track("download", u.pathname.split("/").pop() ?? "");
    if (/^https?:$/.test(u.protocol) && u.host !== location.host) track("outbound", u.hostname.replace(/^www\./, ""));
  } catch { /* ignore bad links */ }
}

function install(): void {
  document.addEventListener("click", onClick, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushEnd();
    else if (!visibleSince) visibleSince = performance.now();
  });
  window.addEventListener("pagehide", flushEnd);
  let raf = 0;
  window.addEventListener("scroll", () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const h = document.documentElement.scrollHeight;
      if (h > 0) maxScroll = Math.max(maxScroll, Math.min(100, Math.round(((window.scrollY + window.innerHeight) / h) * 100)));
    });
  }, { passive: true });
}

/** Call once. Safe to call again. */
export function startTracking(): void {
  if (started) return;
  if (privacySignal() || inConsole() || !ENV.formsEndpoint || !getPrefs().analytics) { decided = true; early.length = 0; return; }
  started = true;
  void loadFeatures().then((f) => {
    decided = true;
    if (!f.analytics) { early.length = 0; return; }
    featureOn = true;
    if (!getPrefs().analytics) { early.length = 0; return; }
    enabled = true;
    install();
    if (latest) pageView(latest);
    for (const [n, l] of early.splice(0)) track(n, l);
  });
}

/** Call whenever the route changes. */
export function trackRoute(path: string): void {
  if (path === latest) return;
  latest = path;
  if (enabled && !inConsole()) pageView(path);
}

// A visitor can switch counting off or on again at any time from Privacy choices in the footer.
if (typeof window !== "undefined") {
  window.addEventListener("tophcomm-prefs", () => {
    if (!getPrefs().analytics) { enabled = false; return; }
    if (privacySignal() || inConsole()) return;
    if (!started) { startTracking(); return; }
    if (featureOn && !enabled) { enabled = true; if (latest) pageView(latest); }
  });
}
