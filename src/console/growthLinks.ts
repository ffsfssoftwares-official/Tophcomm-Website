/** Tracked links: the same page with a source label, so Console > Insights shows which platform brought each visitor. */
export const PLATFORMS: { id: string; label: string; source: string; medium: string }[] = [
  { id: "linkedin", label: "LinkedIn", source: "linkedin", medium: "social" },
  { id: "facebook", label: "Facebook", source: "facebook", medium: "social" },
  { id: "messenger", label: "Messenger", source: "messenger", medium: "social" },
  { id: "instagram", label: "Instagram", source: "instagram", medium: "social" },
  { id: "youtube", label: "YouTube", source: "youtube", medium: "social" },
  { id: "whatsapp", label: "WhatsApp", source: "whatsapp", medium: "social" },
  { id: "x", label: "X", source: "x", medium: "social" },
  { id: "tiktok", label: "TikTok", source: "tiktok", medium: "social" },
  { id: "telegram", label: "Telegram", source: "telegram", medium: "social" },
  { id: "threads", label: "Threads", source: "threads", medium: "social" },
  { id: "pinterest", label: "Pinterest", source: "pinterest", medium: "social" },
  { id: "reddit", label: "Reddit", source: "reddit", medium: "social" },
  { id: "discord", label: "Discord", source: "discord", medium: "social" },
  { id: "jobboard", label: "Job board", source: "jobboard", medium: "referral" },
  { id: "gbp", label: "Google Business Profile", source: "google-business", medium: "organic" },
  { id: "email", label: "Email signature", source: "email-signature", medium: "email" },
  { id: "newsletter", label: "Newsletter", source: "newsletter", medium: "email" },
  { id: "qr", label: "QR code or print", source: "qr", medium: "offline" },
];

export const PAGES: { path: string; label: string }[] = [
  { path: "/", label: "Home" },
  { path: "/services/", label: "Services" },
  { path: "/products/", label: "Products" },
  { path: "/solutions/", label: "Solutions" },
  { path: "/insights/", label: "Insights" },
  { path: "/projects/", label: "Projects" },
  { path: "/about/", label: "About" },
  { path: "/contact/", label: "Contact and booking" },
  { path: "/reviews/", label: "Reviews" },
];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

/** Returns the tracked address, or "" when the page path is not a plain path on this site. */
export function trackedLink(base: string, path: string, platformId: string, campaign: string): string {
  const p = PLATFORMS.find((x) => x.id === platformId);
  let pathname = path.trim();
  if (!p || !/^\/[a-z0-9\-_/.]*$/i.test(pathname) || pathname.includes("..") || pathname.includes("//")) return "";
  if (!pathname.endsWith("/") && !/\.[a-z0-9]{2,5}$/i.test(pathname)) pathname += "/";
  const q = new URLSearchParams({ utm_source: p.source, utm_medium: p.medium });
  const c = slug(campaign);
  if (c) q.set("utm_campaign", c);
  return `${base}${pathname}?${q.toString()}`;
}
