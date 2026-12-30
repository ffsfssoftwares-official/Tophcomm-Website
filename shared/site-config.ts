/**
 * Site configuration that the admin console edits and the website applies at runtime (no rebuild).
 * Shared by the website and the Worker. No dependencies, so both bundlers can import it.
 *
 * Everything here is PUBLIC data. Never put a secret in it: the Turnstile SECRET key, the mail API key and the IP salt
 * live only in Worker secrets. Every string is plain text (React escapes it) and every URL is https.
 * `sanitizeConfig` never throws: it drops anything invalid and reports what it dropped.
 */
import { DESIGN_IDS, isDesignId, type DesignId } from "../src/lib/design-ids";

export const SOCIAL_KEYS = ["linkedin", "facebook", "youtube", "github", "x", "instagram", "tiktok", "whatsapp", "messenger", "telegram", "threads", "pinterest", "reddit", "discord"] as const;
export type SocialKey = (typeof SOCIAL_KEYS)[number];

/** Which text fields of each collection the console may override. */
export const CONTENT_FIELDS = {
  services: ["title", "tagline", "summary"],
  products: ["name", "tagline", "summary"],
  solutions: ["title", "summary"],
  insights: ["title", "excerpt"],
  team: ["name", "role", "bio"],
} as const;
export type CollectionKey = keyof typeof CONTENT_FIELDS;
export const COLLECTIONS = Object.keys(CONTENT_FIELDS) as CollectionKey[];

export const FIELD_LIMITS: Record<string, number> = {
  title: 120, name: 120, tagline: 200, summary: 600, excerpt: 400, role: 140, bio: 1200,
};

export interface Partner {
  id: string;
  name: string;
  /** Media library id of an uploaded logo or photo. */
  logo: string;
  url: string;
  caption: string;
}
export interface ExtraTeamMember {
  id: string;
  name: string;
  role: string;
  bio: string;
  photo: string;
}
export interface SiteConfig {
  version: number;
  updatedAt: string;
  design: { concept: DesignId | ""; defaultTheme: "dark" | "light" | "system"; radius: "concept" | "sharp" | "soft"; glow: boolean };
  hero: { splineUrl: string };
  company: { legalName: string; registration: string; phone: string; address: string };
  emails: { hello: string; sales: string; support: string; security: string; privacy: string };
  social: Partial<Record<SocialKey, string>>;
  integrations: { turnstileSiteKey: string; calLink: string; cfAnalyticsToken: string; ga4Id: string };
  /** Optional site-wide notice at the top of every page. */
  announcement: { enabled: boolean; text: string; linkLabel: string; url: string; tone: "info" | "success" | "warning" };
  /** Search targets: the topics the business wants to be found for. Published as the organisation's `knowsAbout` structured data. */
  seo: { targets: string[] };
  partners: { mode: "tba" | "show"; items: Partner[] };
  content: {
    hidden: string[];
    overrides: Record<string, Record<string, string>>;
    /** Media id of a photo, per team member key such as "team:fritz-f-suarez". */
    photos: Record<string, string>;
    extraTeam: ExtraTeamMember[];
  };
}

export const DEFAULT_CONFIG: SiteConfig = {
  version: 0,
  updatedAt: "",
  design: { concept: "", defaultTheme: "dark", radius: "concept", glow: true },
  hero: { splineUrl: "" },
  company: { legalName: "", registration: "", phone: "", address: "" },
  emails: { hello: "", sales: "", support: "", security: "", privacy: "" },
  social: {},
  integrations: { turnstileSiteKey: "", calLink: "", cfAnalyticsToken: "", ga4Id: "" },
  announcement: { enabled: false, text: "", linkLabel: "", url: "", tone: "info" },
  seo: { targets: [] },
  partners: { mode: "tba", items: [] },
  content: { hidden: [], overrides: {}, photos: {}, extraTeam: [] },
};

export interface Issue {
  path: string;
  message: string;
}

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202E]/g;
const MEDIA_ID = /^[a-f0-9]{24}$/;
const ITEM_ID = /^[a-z0-9]{6,32}$/;
const KEY_RE = /^[a-z]{3,12}:[a-z0-9-]{1,80}$/;
const SPLINE_RE = /^https:\/\/prod\.spline\.design\/[A-Za-z0-9_-]{6,40}\/scene\.splinecode$/;
const CAL_RE = /^[a-zA-Z0-9_-]{1,40}\/[a-zA-Z0-9_-]{1,60}$/;
const TURNSTILE_RE = /^[0-3]x[A-Za-z0-9_-]{10,60}$/;
const CF_TOKEN_RE = /^[a-f0-9]{32}$/;
const GA4_RE = /^G-[A-Z0-9]{6,14}$/;
const EMAIL_RE = /^[^\s@<>"']{1,64}@[a-z0-9.-]{1,200}\.[a-z]{2,24}$/i;
const PHONE_RE = /^[+()\-.\s0-9]{3,30}$/;

export function cleanText(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  return v.replace(CONTROL, "").trim().slice(0, max);
}

export function isHttpsUrl(v: string): boolean {
  if (v.length > 300) return false;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username && !u.password && u.hostname.includes(".");
  } catch {
    return false;
  }
}

/** Only an https URL, or "" . Anything else is rejected. */
export function safeHref(v: unknown): string {
  const s = typeof v === "string" ? v.trim() : "";
  return isHttpsUrl(s) ? s : "";
}

export function sanitizeConfig(raw: unknown): { config: SiteConfig; issues: Issue[] } {
  const issues: Issue[] = [];
  const bad = (path: string, message: string) => issues.push({ path, message });
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const obj = (v: unknown): Record<string, any> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, any>) : {}); // eslint-disable-line @typescript-eslint/no-explicit-any

  const out: SiteConfig = structuredClone(DEFAULT_CONFIG);
  out.version = Number.isInteger(src.version) && src.version >= 0 ? src.version : 0;
  out.updatedAt = typeof src.updatedAt === "string" ? src.updatedAt.slice(0, 40) : "";

  const pick = <T extends string>(path: string, v: unknown, allowed: readonly T[], fallback: T): T => {
    if (v === undefined || v === "") return fallback;
    if (typeof v === "string" && (allowed as readonly string[]).includes(v)) return v as T;
    bad(path, `Must be one of: ${allowed.join(", ")}`);
    return fallback;
  };
  const pattern = (path: string, v: unknown, re: RegExp, hint: string): string => {
    const s = typeof v === "string" ? v.trim() : "";
    if (!s) return "";
    if (re.test(s)) return s;
    bad(path, hint);
    return "";
  };
  const url = (path: string, v: unknown): string => {
    const s = typeof v === "string" ? v.trim() : "";
    if (!s) return "";
    if (isHttpsUrl(s)) return s;
    bad(path, "Must be a full https:// link");
    return "";
  };

  const d = obj(src.design);
  const concept = typeof d.concept === "string" ? d.concept : "";
  if (concept && !isDesignId(concept)) bad("design.concept", `Must be one of: ${DESIGN_IDS.join(", ")}`);
  out.design.concept = isDesignId(concept) ? concept : "";
  out.design.defaultTheme = pick("design.defaultTheme", d.defaultTheme, ["dark", "light", "system"], "dark");
  out.design.radius = pick("design.radius", d.radius, ["concept", "sharp", "soft"], "concept");
  out.design.glow = d.glow === false ? false : true;

  out.hero.splineUrl = pattern("hero.splineUrl", obj(src.hero).splineUrl, SPLINE_RE, "Must be a Spline scene link like https://prod.spline.design/<id>/scene.splinecode");

  const c = obj(src.company);
  out.company.legalName = cleanText(c.legalName, 120);
  out.company.registration = cleanText(c.registration, 60);
  out.company.address = cleanText(c.address, 300);
  out.company.phone = pattern("company.phone", c.phone, PHONE_RE, "Use digits, spaces, + ( ) - . only");

  const e = obj(src.emails);
  for (const k of ["hello", "sales", "support", "security", "privacy"] as const) {
    out.emails[k] = pattern(`emails.${k}`, typeof e[k] === "string" ? e[k].toLowerCase() : "", EMAIL_RE, "Must be an email address");
  }

  const s = obj(src.social);
  for (const k of SOCIAL_KEYS) {
    const v = url(`social.${k}`, s[k]);
    if (v) out.social[k] = v;
  }

  const i = obj(src.integrations);
  out.integrations.turnstileSiteKey = pattern("integrations.turnstileSiteKey", i.turnstileSiteKey, TURNSTILE_RE, "Paste the public SITE key from Cloudflare Turnstile (starts with 0x). Never the secret key.");
  out.integrations.calLink = pattern("integrations.calLink", i.calLink, CAL_RE, "Use the form username/event, for example tophcomm/discovery-call");
  out.integrations.cfAnalyticsToken = pattern("integrations.cfAnalyticsToken", i.cfAnalyticsToken, CF_TOKEN_RE, "Cloudflare Web Analytics token: 32 characters, a-f and 0-9");
  out.integrations.ga4Id = pattern("integrations.ga4Id", i.ga4Id, GA4_RE, "Google Analytics 4 measurement ID, like G-ABC123XYZ");

  const an = obj(src.announcement);
  out.announcement.text = cleanText(an.text, 160);
  out.announcement.linkLabel = cleanText(an.linkLabel, 40);
  out.announcement.url = url("announcement.url", an.url);
  if (out.announcement.url && !out.announcement.linkLabel) out.announcement.linkLabel = "Learn more";
  out.announcement.tone = pick("announcement.tone", an.tone, ["info", "success", "warning"], "info");
  out.announcement.enabled = an.enabled === true && out.announcement.text.length > 0;
  if (an.enabled === true && !out.announcement.text) bad("announcement.text", "Write the message before switching the notice on");

  const sq = obj(src.seo);
  out.seo.targets = [...new Set((Array.isArray(sq.targets) ? sq.targets : []).map((t: unknown) => cleanText(t, 60)).filter((t: string) => t.length >= 3))].slice(0, 30) as string[];

  const p = obj(src.partners);
  out.partners.mode = pick("partners.mode", p.mode, ["tba", "show"], "tba");
  const seen = new Set<string>();
  (Array.isArray(p.items) ? p.items : []).slice(0, 24).forEach((it: unknown, n: number) => {
    const o = obj(it);
    const name = cleanText(o.name, 80);
    if (!name) return bad(`partners.items[${n}].name`, "Name is required");
    let id = typeof o.id === "string" && ITEM_ID.test(o.id) ? o.id : "";
    if (!id || seen.has(id)) id = Math.random().toString(36).slice(2, 12).padEnd(8, "0");
    seen.add(id);
    const logo = pattern(`partners.items[${n}].logo`, o.logo, MEDIA_ID, "Pick an image from the media library");
    out.partners.items.push({ id, name, logo, url: url(`partners.items[${n}].url`, o.url), caption: cleanText(o.caption, 120) });
  });

  const ct = obj(src.content);
  out.content.hidden = [...new Set((Array.isArray(ct.hidden) ? ct.hidden : []).filter((k: unknown): k is string => typeof k === "string" && KEY_RE.test(k)))].slice(0, 120) as string[];
  const ov = obj(ct.overrides);
  for (const key of Object.keys(ov).slice(0, 120)) {
    const m = /^([a-z]+):/.exec(key);
    const coll = m && (m[1] as CollectionKey);
    if (!KEY_RE.test(key) || !coll || !(coll in CONTENT_FIELDS)) {
      bad(`content.overrides.${key.slice(0, 40)}`, "Unknown item");
      continue;
    }
    const fields = obj(ov[key]);
    const clean: Record<string, string> = {};
    for (const f of CONTENT_FIELDS[coll] as readonly string[]) {
      const val = cleanText(fields[f], FIELD_LIMITS[f] ?? 300);
      if (val) clean[f] = val;
    }
    if (Object.keys(clean).length) out.content.overrides[key] = clean;
  }
  const ph = obj(ct.photos);
  for (const key of Object.keys(ph).slice(0, 40)) {
    if (KEY_RE.test(key) && key.startsWith("team:") && typeof ph[key] === "string" && MEDIA_ID.test(ph[key])) out.content.photos[key] = ph[key];
    else if (ph[key]) bad(`content.photos.${key.slice(0, 40)}`, "Invalid photo");
  }
  (Array.isArray(ct.extraTeam) ? ct.extraTeam : []).slice(0, 12).forEach((it: unknown, n: number) => {
    const o = obj(it);
    const name = cleanText(o.name, 120);
    if (!name) return bad(`content.extraTeam[${n}].name`, "Name is required");
    let id = typeof o.id === "string" && ITEM_ID.test(o.id) ? o.id : "";
    if (!id || out.content.extraTeam.some((t) => t.id === id)) id = Math.random().toString(36).slice(2, 12).padEnd(8, "0");
    out.content.extraTeam.push({ id, name, role: cleanText(o.role, 140), bio: cleanText(o.bio, 1200), photo: pattern(`content.extraTeam[${n}].photo`, o.photo, MEDIA_ID, "Pick an image from the media library") });
  });

  return { config: out, issues };
}

/** Public URL of an uploaded image. */
export const mediaUrl = (endpoint: string, id: string): string => `${endpoint.replace(/\/$/, "")}/api/media/${id}`;
