import Fuse from "fuse.js";
import { SERVICES } from "@/data/services";
import { PRODUCTS } from "@/data/products";
import { SOLUTIONS } from "@/data/solutions";
import { INSIGHTS } from "@/data/insights";
import { PROJECTS } from "@/data/projects";

export type SearchKind = "Service" | "Product" | "Solution" | "Insight" | "Project" | "Page";

export interface SearchItem {
  id: string;
  kind: SearchKind;
  title: string;
  description: string;
  keywords: string;
  to: string;
}

const PAGES: SearchItem[] = [
  { id: "p-about", kind: "Page", title: "About", description: "Our story, mission and credentials", keywords: "company who we are mission", to: "/about" },
  { id: "p-team", kind: "Page", title: "Team", description: "Leadership and credentials", keywords: "people founder leadership", to: "/team" },
  { id: "p-contact", kind: "Page", title: "Contact", description: "Talk to us or book a call", keywords: "email phone book call demo support", to: "/contact" },
  { id: "p-reviews", kind: "Page", title: "Client reviews", description: "What clients say about working with us", keywords: "reviews testimonials ratings feedback clients", to: "/reviews" },
  { id: "p-quote", kind: "Page", title: "Get a quote", description: "Tell us about your project", keywords: "quote pricing estimate proposal", to: "/get-quote" },
  { id: "p-downloads", kind: "Page", title: "Downloads", description: "Installers, brochures and release notes", keywords: "download installer windows exe msi", to: "/downloads" },
  { id: "p-security", kind: "Page", title: "Security & trust", description: "How we protect your data and report vulnerabilities", keywords: "security privacy disclosure vulnerability trust", to: "/security" },
  { id: "p-privacy", kind: "Page", title: "Privacy policy", description: "How we handle personal data", keywords: "privacy data protection dpa gdpr", to: "/privacy" },
  { id: "p-terms", kind: "Page", title: "Terms of use", description: "Terms for using this website", keywords: "terms legal conditions", to: "/terms" },
];

function buildItems(): SearchItem[] {
  return [
  ...SERVICES.map<SearchItem>((s) => ({
    id: `s-${s.slug}`,
    kind: "Service",
    title: s.title,
    description: s.tagline,
    keywords: `${s.summary} ${s.deliverables.join(" ")} ${s.category}`,
    to: `/services/${s.slug}`,
  })),
  ...PRODUCTS.map<SearchItem>((p) => ({
    id: `pr-${p.slug}`,
    kind: "Product",
    title: p.name,
    description: p.tagline,
    keywords: `${p.summary} ${p.features.join(" ")} ${p.category} ${p.industries.join(" ")} ${p.deployment.join(" ")}`,
    to: `/products/${p.slug}`,
  })),
  ...SOLUTIONS.map<SearchItem>((s) => ({
    id: `so-${s.slug}`,
    kind: "Solution",
    title: s.title,
    description: s.summary,
    keywords: s.challenges.join(" "),
    to: `/solutions#${s.slug}`,
  })),
  ...INSIGHTS.map<SearchItem>((i) => ({
    id: `i-${i.slug}`,
    kind: "Insight",
    title: i.title,
    description: i.excerpt,
    keywords: i.tags.join(" "),
    to: `/insights/${i.slug}`,
  })),
  ...PROJECTS.map<SearchItem>((p) => ({
    id: `pj-${p.slug}`,
    kind: "Project",
    title: p.title,
    description: p.summary,
    keywords: `${p.client} ${p.sector}`,
    to: `/projects/${p.slug}`,
  })),
  ...PAGES,
  ];
}

export let SEARCH_ITEMS: SearchItem[] = buildItems();

function buildFuse(items: SearchItem[]) {
  return new Fuse(items, {
    keys: [
      { name: "title", weight: 0.5 },
      { name: "description", weight: 0.25 },
      { name: "keywords", weight: 0.25 },
    ],
    threshold: 0.35,
    ignoreLocation: true,
    minMatchCharLength: 2,
  });
}
let fuse = buildFuse(SEARCH_ITEMS);

/** Rebuild the index after the console changes what is visible. */
export function rebuildSearchIndex(): void {
  SEARCH_ITEMS = buildItems();
  fuse = buildFuse(SEARCH_ITEMS);
}

export function searchSite(query: string, limit = 12): SearchItem[] {
  const q = query.trim();
  if (!q) return SEARCH_ITEMS.filter((i) => i.kind === "Service" || (i.kind === "Product" && i.id === "pr-fs-erp")).slice(0, 8);
  return fuse.search(q, { limit }).map((r) => r.item);
}
