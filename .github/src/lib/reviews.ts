import { useEffect, useState } from "react";
import { ENV } from "@/config";

export interface PublicReview {
  id: string;
  kind: "company" | "individual";
  name: string;
  role: string;
  company: string;
  rating: number;
  text: string;
  at: string;
  sourceLabel: string;
  sourceUrl: string;
}

export interface ReviewsPublic {
  pageEnabled: boolean;
  tabEnabled: boolean;
  count: number;
  average: number;
  distribution: number[];
  reviews: PublicReview[];
  links: { label: string; url: string }[];
}

const EMPTY: ReviewsPublic = { pageEnabled: false, tabEnabled: false, count: 0, average: 0, distribution: [0, 0, 0, 0, 0], reviews: [], links: [] };

let cached: Promise<ReviewsPublic> | null = null;

/** One request per page load, shared by the ratings tab and the reviews page. Any failure means "show nothing". */
export function loadReviews(force = false): Promise<ReviewsPublic> {
  if (!force && cached) return cached;
  cached = (async () => {
    if (!ENV.formsEndpoint) return EMPTY;
    try {
      const res = await fetch(`${ENV.formsEndpoint}/api/reviews`, { mode: "cors", credentials: "omit" });
      if (!res.ok) return EMPTY;
      const j = await res.json();
      if (!j?.ok) return EMPTY;
      const dist = Array.isArray(j.distribution) ? j.distribution.slice(0, 5).map((n: unknown) => Number(n) || 0) : [0, 0, 0, 0, 0];
      while (dist.length < 5) dist.push(0);
      return {
        pageEnabled: j.pageEnabled === true,
        tabEnabled: j.tabEnabled === true,
        count: Number(j.count) || 0,
        average: Number(j.average) || 0,
        distribution: dist,
        reviews: Array.isArray(j.reviews) ? j.reviews : [],
        links: Array.isArray(j.links) ? j.links : [],
      } as ReviewsPublic;
    } catch {
      return EMPTY;
    }
  })();
  return cached;
}

/** `loading` is true until the first answer; `data` is the empty state when the Worker is unreachable. */
export function useReviews(): { data: ReviewsPublic; loading: boolean } {
  const [state, setState] = useState<{ data: ReviewsPublic; loading: boolean }>({ data: EMPTY, loading: true });
  useEffect(() => {
    let alive = true;
    loadReviews().then((data) => { if (alive) setState({ data, loading: false }); });
    return () => { alive = false; };
  }, []);
  return state;
}

export type InviteCheck = { ok: true; label: string; kind: "company" | "individual" } | { ok: false };

export async function checkInvite(token: string): Promise<InviteCheck> {
  if (!/^[a-f0-9]{32}$/.test(token) || !ENV.formsEndpoint) return { ok: false };
  try {
    const res = await fetch(`${ENV.formsEndpoint}/api/reviews/invite?t=${token}`, { mode: "cors", credentials: "omit", cache: "no-store" });
    if (!res.ok) return { ok: false };
    const j = await res.json();
    return j?.ok ? { ok: true, label: String(j.label ?? ""), kind: j.kind === "individual" ? "individual" : "company" } : { ok: false };
  } catch {
    return { ok: false };
  }
}

export interface ReviewPayload {
  token: string;
  name: string;
  role: string;
  company: string;
  rating: number;
  text: string;
  consent: true;
}

export async function submitReview(
  payload: ReviewPayload,
  turnstileToken: string,
  meta: { startedAt: number; honeypot: string },
): Promise<{ ok: boolean; message: string }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(`${ENV.formsEndpoint}/api/reviews/submit`, {
      method: "POST",
      mode: "cors",
      credentials: "omit",
      referrerPolicy: "strict-origin-when-cross-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, turnstileToken, startedAt: meta.startedAt, website: meta.honeypot }),
      signal: controller.signal,
    });
    if (res.ok) return { ok: true, message: "Thank you. Your review was received and will appear once our team approves it." };
    if (res.status === 429) return { ok: false, message: "Too many attempts. Please wait a while and try again." };
    if (res.status === 404 || res.status === 410) return { ok: false, message: "This review link has already been used or has expired. Please ask us for a new one." };
    return { ok: false, message: "We could not send your review. Please try again in a moment." };
  } catch {
    return { ok: false, message: "We could not reach the server. Please try again in a moment." };
  } finally {
    window.clearTimeout(timer);
  }
}
