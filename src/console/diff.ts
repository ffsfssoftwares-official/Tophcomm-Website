import type { SiteConfig } from "../../shared/site-config";

const j = (v: unknown) => JSON.stringify(v);

/** Plain-language list of what differs between two configs, for the publish confirmation and the Overview. */
export function changedSections(a: SiteConfig, b: SiteConfig): string[] {
  const out: string[] = [];
  if (j(a.design) !== j(b.design)) out.push("Design");
  if (j(a.hero) !== j(b.hero)) out.push("Home 3D scene");
  if (j(a.announcement) !== j(b.announcement)) out.push("Site notice");
  if (j(a.company) !== j(b.company)) out.push("Company details");
  if (j(a.emails) !== j(b.emails)) out.push("Email addresses");
  if (j(a.social) !== j(b.social)) out.push("Social links");
  if (j(a.integrations) !== j(b.integrations)) out.push("Integrations");
  if (j(a.seo) !== j(b.seo)) out.push("Search targets");
  if (j(a.partners) !== j(b.partners)) out.push("Partners");
  if (j(a.content.hidden) !== j(b.content.hidden)) out.push("Shown and hidden items");
  if (j(a.content.overrides) !== j(b.content.overrides)) out.push("Reworded text");
  if (j(a.content.photos) !== j(b.content.photos) || j(a.content.extraTeam) !== j(b.content.extraTeam)) out.push("Team");
  return out;
}

const LABEL: Record<string, string> = { draft_saved: "Saved a draft", published: "Published", restored: "Restored", image_uploaded: "Uploaded an image", image_deleted: "Deleted an image" };
export const describeAction = (a: string): string => LABEL[a] ?? a;
