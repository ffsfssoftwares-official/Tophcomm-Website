/**
 * Central site configuration. Single source of truth for brand, nav, flags and public env values.
 * Everything here is PUBLIC. Never place secrets in this file.
 */

// Temporary placeholder scene from the motionsites.ai template.
// Replace this single constant with your own Spline scene URL before public launch (see docs/SPLINE-REPLACEMENT.md).
export const SPLINE_SCENE_URL =
  "https://prod.spline.design/Slk6b8kz3LRlKiyk/scene.splinecode";

export interface SiteInfo {
  name: string;
  division: string;
  legalCredit: string;
  /** Registered company name, edited in the console. */
  legalName: string;
  phone: string;
  address: string;
  registration: string;
  domain: string;
  url: string;
  tagline: string;
  description: string;
  emails: { hello: string; sales: string; support: string; security: string; privacy: string };
  country: string;
  year: number;
  socials: { label: string; href: string }[];
  /** Topics the business wants to be found for. Published as the organisation's `knowsAbout`; editable in Console > Growth. */
  knowsAbout: string[];
}

/** Defaults. The console can override contact, legal and social values at runtime (see lib/site-config.ts). */
export const SITE_DEFAULTS: SiteInfo = {
  name: "Tophcomm Systems",
  division: "FS Softwares",
  legalCredit: "FS Softwares",
  legalName: "Tophcomm Systems Inc.",
  phone: "",
  address: "",
  registration: "",
  domain: "tophcomm.systems",
  url: "https://tophcomm.systems",
  tagline: "Integrated Innovation. Smart Solutions.",
  description:
    "Telecom infrastructure services and enterprise software, engineered end to end. From network deployment to FS Softwares ERP, we build systems that perform, scale and stay secure.",
  emails: {
    hello: "hello@tophcomm.systems",
    sales: "sales@tophcomm.systems",
    support: "support@tophcomm.systems",
    security: "security@tophcomm.systems",
    privacy: "privacy@tophcomm.systems",
  },
  country: "Philippines",
  year: 2026,
  socials: [
    { label: "LinkedIn", href: "https://www.linkedin.com/company/tophcommsystems" },
    { label: "Facebook", href: "https://www.facebook.com/tophcommsystems" },
    { label: "YouTube", href: "https://www.youtube.com/tophcommsystems" },
  ],
  knowsAbout: [
    "Telecom infrastructure services",
    "Network deployment and optimization",
    "Enterprise software development",
    "ERP implementation and integration",
    "Construction ERP software",
    "Project costing and procurement software",
    "Cybersecurity and compliance advisory",
    "Project and program management",
  ],
};

/** Live site values. Mutated in place by applyConfig() so every component reads the console's settings. */
export const SITE: SiteInfo = structuredClone(SITE_DEFAULTS);

export const NAV_LINKS = [
  { label: "Services", to: "/services" },
  { label: "Products", to: "/products" },
  { label: "Solutions", to: "/solutions" },
  { label: "Projects", to: "/projects" },
  { label: "About", to: "/about" },
  { label: "Team", to: "/team" },
  { label: "Contact", to: "/contact" },
] as const;

export const FOOTER_GROUPS = [
  {
    title: "Company",
    links: [
      { label: "About", to: "/about" },
      { label: "Team", to: "/team" },
      { label: "Projects", to: "/projects" },
      { label: "Insights", to: "/insights" },
      { label: "Client reviews", to: "/reviews" },
      { label: "Contact", to: "/contact" },
    ],
  },
  {
    title: "Offerings",
    links: [
      { label: "Services", to: "/services" },
      { label: "Products", to: "/products" },
      { label: "FS Softwares ERP", to: "/products/fs-erp" },
      { label: "Solutions", to: "/solutions" },
      { label: "Downloads", to: "/downloads" },
    ],
  },
  {
    title: "Trust",
    links: [
      { label: "Security", to: "/security" },
      { label: "Privacy", to: "/privacy" },
      { label: "Terms", to: "/terms" },
      { label: "Cookies", to: "/cookies" },
      { label: "Refunds", to: "/refunds" },
      { label: "Accessibility", to: "/accessibility" },
    ],
  },
] as const;

/**
 * Content flags. Sections stay hidden until REAL content is supplied (no invented clients, stats or testimonials).
 */
export const CONTENT_FLAGS = {
  showMetrics: false,
  showClientLogos: false,
  showTestimonials: false,
  showCaseStudies: false,
} as const;

const BUILD_ENV = {
  turnstileSiteKey: (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) ?? "",
  formsEndpoint:
    (import.meta.env.VITE_FORMS_ENDPOINT as string | undefined) || "https://forms.tophcomm.systems",
  analyticsToken: (import.meta.env.VITE_CF_ANALYTICS_TOKEN as string | undefined) ?? "",
  // Empty until a real Cal.com event exists (Console > Integrations or VITE_CAL_LINK). The booking dialog shows email options meanwhile.
  calLink: (import.meta.env.VITE_CAL_LINK as string | undefined) || "",
  ga4Id: (import.meta.env.VITE_GA4_ID as string | undefined) ?? "",
};
/** Build-time defaults. The console's integrations settings win when set. */
export const ENV_DEFAULTS = BUILD_ENV;
export const ENV = { ...BUILD_ENV };

// Cloudflare's published always-pass Turnstile test key, used only when no site key is configured.
export const TURNSTILE_TEST_KEY = "1x00000000000000000000AA";

// Credentials of the founder, shown as supplied (codes only; no expansions are asserted).
export const CREDENTIALS = ["CLSSMBB®", "CPM®", "CLMP®", "CLSCM®", "CISSP®", "PMP®"] as const;
