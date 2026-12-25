import { ENV, SITE } from "@/config";
import { track } from "@/lib/track";

export type FormKind = "contact" | "quote" | "newsletter";

export interface SubmitResult {
  ok: boolean;
  message: string;
}

/**
 * Posts to the Cloudflare Worker. The Worker verifies Origin, size, honeypot, time-trap,
 * Turnstile token, schema and rate limit. Responses are intentionally generic.
 */
export async function submitForm(
  kind: FormKind,
  payload: Record<string, unknown>,
  turnstileToken: string,
  meta: { startedAt: number; honeypot: string },
): Promise<SubmitResult> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(`${ENV.formsEndpoint}/submit`, {
      method: "POST",
      mode: "cors",
      credentials: "omit",
      referrerPolicy: "strict-origin-when-cross-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind,
        data: payload,
        turnstileToken,
        startedAt: meta.startedAt,
        website: meta.honeypot,
      }),
      signal: controller.signal,
    });

    if (res.ok) {
      track("form_submit", kind);
      return { ok: true, message: "Thank you. We have received your message and will respond within one business day." };
    }
    if (res.status === 429) {
      return { ok: false, message: "Too many requests. Please wait a while and try again." };
    }
    let code = "";
    try {
      const body = await res.json();
      if (typeof body?.error === "string" && /^[a-z0-9_]{2,24}$/.test(body.error)) code = body.error;
    } catch { /* no body */ }
    return {
      ok: false,
      message: `We could not send your message. Please email ${SITE.emails.hello} directly.${code ? ` (code: ${code})` : ""}`,
    };
  } catch {
    return {
      ok: false,
      message: `We could not reach the server. Please email ${SITE.emails.hello} directly.`,
    };
  } finally {
    window.clearTimeout(timeout);
  }
}
