import { ENV } from "@/config";

export interface FlowOption { id: string; label: string; answer: string; topic: string; next: string; handoff: boolean }
export interface FlowQuestion { id: string; text: string; options: FlowOption[] }
export interface Flow { closed: boolean; intro: string; questions: FlowQuestion[] }

const TOPICS = ["General enquiry", "Services", "Products & demo", "Partnerships", "Support", "Security report"];
const clip = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");

/** The guided questions for the chat, already resolved by the Worker for the current time (after hours, away). Any failure means "no guided questions". */
export async function loadFlow(): Promise<Flow | null> {
  if (!ENV.formsEndpoint) return null;
  try {
    const res = await fetch(`${ENV.formsEndpoint}/api/chat/flow`, { mode: "cors", credentials: "omit" });
    if (!res.ok) return null;
    const j = await res.json();
    if (j?.enabled !== true || !Array.isArray(j.questions)) return null;
    const questions: FlowQuestion[] = j.questions.slice(0, 8).map((q: Record<string, unknown>) => ({
      id: clip(q.id, 24),
      text: clip(q.text, 200),
      options: (Array.isArray(q.options) ? q.options : []).slice(0, 6).map((o: Record<string, unknown>) => ({
        id: clip(o.id, 24), label: clip(o.label, 60), answer: clip(o.answer, 700),
        topic: TOPICS.includes(o.topic as string) ? (o.topic as string) : "",
        next: clip(o.next, 24), handoff: o.handoff === true,
      })).filter((o: FlowOption) => o.label),
    })).filter((q: FlowQuestion) => q.id && q.text && q.options.length > 0);
    return questions.length ? { closed: j.closed === true, intro: clip(j.intro, 200), questions } : null;
  } catch {
    return null;
  }
}
