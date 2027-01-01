import { DEFAULT_DESIGN, THEME_COLORS, isDesignId, type DesignId } from "./design-ids";

export { DESIGN_IDS, DEFAULT_DESIGN, isDesignId, type DesignId } from "./design-ids";

export const DESIGN_KEY = "tophcomm-design";

export interface DesignInfo {
  id: DesignId;
  name: string;
  summary: string;
  detail: string;
}

export const DESIGNS: DesignInfo[] = [
  {
    id: "facet",
    name: "Facet Glass",
    summary: "Smoked glass over near-black, with a lavender light.",
    detail: "The design applied so far. Translucent panels, soft glow that follows the pointer, a light pill button that turns green on hover.",
  },
  {
    id: "sentinel",
    name: "Sentinel Green",
    summary: "Neutral black with signal green.",
    detail: "The original motionsites direction: plain dark surfaces, one confident green accent, and the light theme in mist grey with deep green.",
  },
  {
    id: "navygold",
    name: "Navy and Gold",
    summary: "Deep navy with brass accents.",
    detail: "A formal, enterprise look for contracts and board decks. Gold highlights on navy in the dark theme, navy ink on warm paper in the light theme, squarer corners.",
  },
  {
    id: "paper",
    name: "Ink and Paper",
    summary: "Flat surfaces, square corners, serif headings.",
    detail: "Reads like a technical journal: graphite or cool white paper, ink-blue accent, serif headlines, almost no glass.",
  },
];

export function labEnabled(): boolean {
  return document.documentElement.getAttribute("data-design-lab") === "1";
}

/** The design chosen at build time (VITE_DESIGN). It is what visitors see once the site is live. */
export function buildDefaultDesign(): DesignId {
  const v = document.documentElement.getAttribute("data-design-default");
  return isDesignId(v) ? v : DEFAULT_DESIGN;
}

export function currentDesign(): DesignId {
  const v = document.documentElement.getAttribute("data-design");
  return isDesignId(v) ? v : buildDefaultDesign();
}

export function themeColorFor(design: DesignId, theme: "dark" | "light"): string {
  return THEME_COLORS[design][theme];
}
