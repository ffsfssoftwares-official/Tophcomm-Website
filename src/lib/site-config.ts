/**
 * Runtime site configuration. The admin console edits it; the website applies it without a rebuild.
 *
 *  1. The cached copy (localStorage) is applied before the first render.
 *  2. The published copy is fetched from the Worker; the page re-renders only if it changed.
 *  3. Draft preview: opening the site with ?preview=draft (in a signed-in browser) shows the unpublished draft.
 *
 * Every value passes through sanitizeConfig first, in the Worker on write and here on read.
 */
import { DEFAULT_CONFIG, mediaUrl, sanitizeConfig, type SiteConfig } from "../../shared/site-config";
import { ENV, ENV_DEFAULTS, SITE, SITE_DEFAULTS } from "@/config";
import { SERVICES } from "@/data/services";
import { PRODUCTS } from "@/data/products";
import { SOLUTIONS } from "@/data/solutions";
import { INSIGHTS } from "@/data/insights";
import { TEAM } from "@/data/team";
import { rebuildSearchIndex } from "@/lib/search";
import { isDesignId } from "@/lib/design-ids";

export const CONFIG_CACHE_KEY = "tophcomm-config-v1";
const PREVIEW_KEY = "tophcomm-preview-draft";

type Listener = () => void;
let current: SiteConfig = structuredClone(DEFAULT_CONFIG);
let draftPreview = false;
const listeners = new Set<Listener>();

export const getConfig = (): SiteConfig => current;
export const isDraftPreview = (): boolean => draftPreview;
export function subscribeConfig(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// ---------------------------------------------------------------- content patching
type AnyItem = { slug: string } & Record<string, unknown>;
const pristine: Record<string, AnyItem[]> = {};
const COLLECTION_DATA: Record<string, AnyItem[]> = {
  services: SERVICES as unknown as AnyItem[],
  products: PRODUCTS as unknown as AnyItem[],
  solutions: SOLUTIONS as unknown as AnyItem[],
  insights: INSIGHTS as unknown as AnyItem[],
  team: TEAM as unknown as AnyItem[],
};

function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

/** The built-in items before any console change. The console lists these so hidden items can be shown again. */
export function pristineItems(coll: string): AnyItem[] {
  if (!pristine[coll] && COLLECTION_DATA[coll]) pristine[coll] = structuredClone(COLLECTION_DATA[coll]);
  return pristine[coll] ?? [];
}

function applyContent(cfg: SiteConfig): void {
  const hidden = new Set(cfg.content.hidden);
  for (const [coll, arr] of Object.entries(COLLECTION_DATA)) {
    if (!pristine[coll]) pristine[coll] = structuredClone(arr);
    const next = pristine[coll]
      .filter((it) => !hidden.has(`${coll}:${it.slug}`))
      .map((it) => {
        const copy = structuredClone(it);
        const ov = cfg.content.overrides[`${coll}:${it.slug}`];
        if (ov) Object.assign(copy, ov);
        if (coll === "team") {
          const photo = cfg.content.photos[`team:${it.slug}`];
          if (photo) copy.photo = mediaUrl(ENV.formsEndpoint, photo);
          if (ov?.name) copy.initials = initials(ov.name);
        }
        return copy;
      });
    if (coll === "team") {
      for (const m of cfg.content.extraTeam) {
        if (hidden.has(`team:x-${m.id}`)) continue;
        next.push({
          slug: `x-${m.id}`,
          name: m.name,
          role: m.role,
          initials: initials(m.name),
          credentials: [],
          bio: m.bio,
          focus: [],
          photo: m.photo ? mediaUrl(ENV.formsEndpoint, m.photo) : undefined,
        } as unknown as AnyItem);
      }
    }
    arr.length = 0;
    arr.push(...next);
  }
  rebuildSearchIndex();
}

// ---------------------------------------------------------------- site values
const SOCIAL_LABELS: Record<string, string> = {
  linkedin: "LinkedIn", facebook: "Facebook", youtube: "YouTube", github: "GitHub", x: "X", instagram: "Instagram", tiktok: "TikTok",
  whatsapp: "WhatsApp", messenger: "Messenger", telegram: "Telegram", threads: "Threads", pinterest: "Pinterest", reddit: "Reddit", discord: "Discord",
};

function applySite(cfg: SiteConfig): void {
  for (const k of ["hello", "sales", "support", "security", "privacy"] as const) {
    SITE.emails[k] = cfg.emails[k] || SITE_DEFAULTS.emails[k];
  }
  SITE.legalName = cfg.company.legalName || SITE_DEFAULTS.legalName;
  SITE.phone = cfg.company.phone;
  SITE.address = cfg.company.address;
  SITE.registration = cfg.company.registration;
  const configured = Object.entries(cfg.social).map(([k, href]) => ({ label: SOCIAL_LABELS[k] ?? k, href: href as string }));
  SITE.socials = configured.length ? configured : [...SITE_DEFAULTS.socials];
  SITE.knowsAbout = cfg.seo.targets.length ? [...cfg.seo.targets] : [...SITE_DEFAULTS.knowsAbout];

  ENV.turnstileSiteKey = cfg.integrations.turnstileSiteKey || ENV_DEFAULTS.turnstileSiteKey;
  ENV.calLink = cfg.integrations.calLink || ENV_DEFAULTS.calLink;
  ENV.analyticsToken = cfg.integrations.cfAnalyticsToken || ENV_DEFAULTS.analyticsToken;
  ENV.ga4Id = cfg.integrations.ga4Id || ENV_DEFAULTS.ga4Id;
}

/** Design, theme, radius and glow. Visitors' own saved choices (theme toggle, design lab) always win. */
export function applyDisplay(cfg: SiteConfig): void {
  const root = document.documentElement;
  const buildDefault = root.getAttribute("data-design-build") || root.getAttribute("data-design-default") || "facet";
  if (!root.hasAttribute("data-design-build")) root.setAttribute("data-design-build", buildDefault);
  const fallback = cfg.design.concept || buildDefault;
  root.setAttribute("data-design-default", fallback);

  let design = fallback;
  if (root.getAttribute("data-design-lab") === "1") {
    try {
      const saved = localStorage.getItem("tophcomm-design");
      if (saved && isDesignId(saved)) design = saved;
    } catch {
      /* ignore */
    }
  }
  root.setAttribute("data-design", design);

  let theme: "dark" | "light" = cfg.design.defaultTheme === "light" ? "light" : "dark";
  if (cfg.design.defaultTheme === "system") theme = matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  try {
    const saved = localStorage.getItem("tophcomm-theme");
    if (saved === "light" || saved === "dark") theme = saved;
  } catch {
    /* ignore */
  }
  root.setAttribute("data-theme", theme);
  root.setAttribute("data-radius", cfg.design.radius);
  root.setAttribute("data-glow", cfg.design.glow ? "on" : "off");
}

function applyAll(cfg: SiteConfig): void {
  current = cfg;
  applyContent(cfg);
  applySite(cfg);
  applyDisplay(cfg);
}

// ---------------------------------------------------------------- load / cache
function readCache(): SiteConfig | null {
  try {
    const raw = localStorage.getItem(CONFIG_CACHE_KEY);
    return raw ? sanitizeConfig(JSON.parse(raw)).config : null;
  } catch {
    return null;
  }
}
function writeCache(cfg: SiteConfig): void {
  try {
    localStorage.setItem(CONFIG_CACHE_KEY, JSON.stringify(cfg));
  } catch {
    /* storage can be blocked */
  }
}

/** Apply the cached config synchronously. Call before the first render. */
export function initConfigFromCache(): void {
  try {
    const p = new URLSearchParams(location.search).get("preview");
    if (p === "draft") sessionStorage.setItem(PREVIEW_KEY, "1");
    if (p === "off") sessionStorage.removeItem(PREVIEW_KEY);
    draftPreview = sessionStorage.getItem(PREVIEW_KEY) === "1";
  } catch {
    draftPreview = false;
  }
  if (draftPreview) return; // never show a cached public copy while previewing
  const cached = readCache();
  if (cached) applyAll(cached);
}

async function fetchJson(url: string, init?: RequestInit): Promise<unknown | null> {
  const ctl = new AbortController();
  const timer = window.setTimeout(() => ctl.abort(), 6000);
  try {
    const res = await fetch(url, { ...init, signal: ctl.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/** Fetch the latest config. Returns true when it differs from what is applied. */
export async function refreshConfig(): Promise<boolean> {
  let raw: unknown | null;
  if (draftPreview) {
    const state = (await fetchJson(`${ENV.formsEndpoint}/api/admin/state`, { credentials: "include" })) as { draft?: unknown } | null;
    raw = state?.draft ?? null;
  } else {
    raw = await fetchJson(`${ENV.formsEndpoint}/api/config`, { cache: "no-store" });
  }
  if (!raw) return false;
  const { config } = sanitizeConfig(raw);
  if (JSON.stringify(config) === JSON.stringify(current)) return false;
  applyAll(config);
  if (!draftPreview) writeCache(config);
  listeners.forEach((l) => l());
  return true;
}

export function exitPreview(): void {
  try {
    sessionStorage.removeItem(PREVIEW_KEY);
  } catch {
    /* ignore */
  }
  location.assign(location.pathname);
}
