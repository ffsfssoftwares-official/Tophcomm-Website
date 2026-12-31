/**
 * Visitor privacy choices, kept only in this browser.
 *  analytics : count my visit on tophcomm.systems' own systems (default on; off stops all counting)
 *  scene     : load the 3D home-page scene from Spline, a third party (default on; off shows a still picture and Spline never sees the visit)
 * Nothing is stored while both are on. A setting is written only when a visitor turns something off, because that choice has to be remembered.
 */
const KEY = "tophcomm-prefs";
export interface Prefs { analytics: boolean; scene: boolean }
const ON: Prefs = { analytics: true, scene: true };
let memory: Prefs | null = null; // used when storage is blocked: the choice then lasts for this visit

export function getPrefs(): Prefs {
  if (memory) return { ...memory };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...ON };
    const o = JSON.parse(raw) as Partial<Prefs>;
    return { analytics: o.analytics !== false, scene: o.scene !== false };
  } catch {
    return { ...ON };
  }
}

export function setPrefs(change: Partial<Prefs>): void {
  const next = { ...getPrefs(), ...change };
  memory = next;
  try {
    if (next.analytics && next.scene) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* blocked storage: the in-memory copy keeps the choice for this visit */
  }
  window.dispatchEvent(new Event("tophcomm-prefs"));
}

export const openPrivacyChoices = (): void => { window.dispatchEvent(new Event("tophcomm-open-privacy")); };
