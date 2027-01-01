/**
 * Design concepts. Shared by the app and by vite.config.ts (which injects the same list and colours into the inline
 * theme script), so keep this file free of imports.
 * A design is independent of the dark/light theme: every concept ships both.
 */
export const DESIGN_IDS = ["facet", "sentinel", "navygold", "paper"] as const;
export type DesignId = (typeof DESIGN_IDS)[number];

export const DEFAULT_DESIGN: DesignId = "facet";

/** Browser chrome colour (meta theme-color) per design and theme. Matches each design's --background. */
export const THEME_COLORS: Record<DesignId, { dark: string; light: string }> = {
  facet: { dark: "#050507", light: "#e6e7ed" },
  sentinel: { dark: "#090a0c", light: "#f1f3f2" },
  navygold: { dark: "#090e1a", light: "#f6f4ee" },
  paper: { dark: "#131416", light: "#f3f5f7" },
};

export function isDesignId(v: unknown): v is DesignId {
  return typeof v === "string" && (DESIGN_IDS as readonly string[]).includes(v);
}
