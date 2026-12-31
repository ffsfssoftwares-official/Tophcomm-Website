/**
 * Per-route metadata used at BUILD time (scripts/postbuild.mjs bundles this file) to write a static HTML shell for
 * every public route, so GitHub Pages answers deep links with HTTP 200 and the right title, description and canonical.
 * Keep the static entries in sync with the <Seo> / <LegalLayout> props in src/pages; the e2e suite compares them
 * with what the page actually renders.
 */
import { SERVICES } from "@/data/services";
import { PRODUCTS } from "@/data/products";
import { INSIGHTS } from "@/data/insights";

export interface RouteMeta {
  path: string;
  title: string; // without the " | Tophcomm Systems" suffix
  description: string;
}

const STATIC: RouteMeta[] = [
  { path: "/about", title: "About", description: "Tophcomm Systems delivers telecom infrastructure services and enterprise software. FS Softwares is our products division, building the Construction and Architectural Management ERP." },
  { path: "/services", title: "Services", description: "Telecom infrastructure services, network deployment, enterprise software development, ERP implementation, cybersecurity advisory and programme management from Tophcomm Systems." },
  { path: "/products", title: "Products", description: "Explore FS Softwares products: the Construction and Architectural Management ERP and its project costing, procurement, inventory, accounting, document control and reporting modules." },
  { path: "/solutions", title: "Solutions by industry", description: "Solutions for construction and architecture, telecom and network, enterprise and SME, and government and public sector organizations." },
  { path: "/projects", title: "Projects", description: "How Tophcomm Systems and FS Softwares run engagements, and how to request references under NDA." },
  { path: "/team", title: "Team", description: "Meet the leadership behind Tophcomm Systems and FS Softwares, and the credentials that guide how we deliver." },
  { path: "/insights", title: "Insights", description: "Practical articles on ERP selection, secure web architecture and telecom rollout delivery from Tophcomm Systems and FS Softwares." },
  { path: "/reviews", title: "Client reviews", description: "What clients say about working with Tophcomm Systems and FS Softwares. Every review is written by the client and approved before it is shown." },
  { path: "/contact", title: "Contact", description: "Contact Tophcomm Systems and FS Softwares. Send a message, book a call or request a quote. We respond within one business day." },
  { path: "/get-quote", title: "Get a quote", description: "Request a tailored quote for Tophcomm Systems services or FS Softwares products in five short steps." },
  { path: "/downloads", title: "Downloads", description: "Download the Tophcomm Systems Windows installer in web-based or standalone editions, with SHA-256 checksums for verification." },
  { path: "/security", title: "Security & trust", description: "How Tophcomm Systems protects its website and your data, and how to report a vulnerability responsibly." },
  { path: "/privacy", title: "Privacy policy", description: "How Tophcomm Systems and FS Softwares collect, use, store and protect personal data, aligned with the Philippine Data Privacy Act (RA 10173) and GDPR principles." },
  { path: "/terms", title: "Terms of use", description: "Terms governing the use of the Tophcomm Systems and FS Softwares website." },
  { path: "/cookies", title: "Cookie notice", description: "Tophcomm Systems uses no advertising or tracking cookies. This notice explains the limited browser storage the site uses." },
  { path: "/refunds", title: "Refund policy", description: "How refunds, cancellations and credits work for Tophcomm Systems services and FS Softwares products." },
  { path: "/accessibility", title: "Accessibility statement", description: "Our commitment to an accessible website: the WCAG 2.2 AA target, what we do to meet it, known limits and how to tell us about a problem." },
];

export function routeMetas(): RouteMeta[] {
  return [
    ...STATIC,
    ...SERVICES.map((s) => ({ path: `/services/${s.slug}`, title: s.title, description: s.summary })),
    ...PRODUCTS.map((p) => ({ path: `/products/${p.slug}`, title: p.name, description: p.summary })),
    ...INSIGHTS.map((i) => ({ path: `/insights/${i.slug}`, title: i.title, description: i.excerpt })),
  ];
}
