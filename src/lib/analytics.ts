import { ENV } from "@/config";

/** Cloudflare Web Analytics: cookie-less, no personal data, no consent banner required. Disabled when no token is set. */
export function initAnalytics(): void {
  if (!ENV.analyticsToken || document.getElementById("cf-beacon")) return;
  const script = document.createElement("script");
  script.id = "cf-beacon";
  script.defer = true;
  script.src = "https://static.cloudflareinsights.com/beacon.min.js";
  script.setAttribute("data-cf-beacon", JSON.stringify({ token: ENV.analyticsToken }));
  document.head.appendChild(script);
}
