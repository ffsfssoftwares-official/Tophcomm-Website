import { mailConfigured, sendMail, type MailEnv } from "./mail";
import { z } from "zod";
import { handleApi } from "./admin";
import { rateLimited, verifyTurnstile } from "./guards";
import type { AccessEnv } from "./jwt";
import type { InsightsEnv } from "./insights-env";
import { purgeOld } from "./analytics";
import { chatReady } from "./chat";
import { afterSubmit, defer, followReady, runSequences, type FollowEnv } from "./followups";

// Workers disallow eval; skip zod's JIT probe entirely.
z.config({ jitless: true });

/**
 * Tophcomm Systems forms Worker.
 *
 * Defences, in order:
 *  1. Method + path allow-list            (POST /submit only; OPTIONS for CORS preflight)
 *  2. Origin allow-list + CORS lock       (only https://tophcomm.systems)
 *  3. Content-Type + body size cap        (10 KB)
 *  4. Honeypot + time-trap                (bots fill hidden field / submit instantly)
 *  5. Cloudflare Turnstile verification   (server side, bound to the client IP)
 *  6. Per-IP rate limit                   (hashed IP, KV counter, default 5/hour)
 *  7. Strict schema validation (zod)      (re-validates everything the client already checked)
 *  8. Generic responses, no PII in logs
 */

export interface Env extends AccessEnv, InsightsEnv, Pick<FollowEnv, "SEQ_DAILY_CAP" | "SEQ_RUN_CAP"> {
  ALLOWED_ORIGINS: string;
  MAIL_FROM: string;
  MAIL_TO: string;
  MIN_FILL_MS: string;
  RATE_LIMIT_PER_HOUR: string;
  FORMS_KV: KVNamespace;
  TURNSTILE_SECRET: string;
  RESEND_API_KEY?: string;
  MAIL?: MailEnv["MAIL"];
  NOTIFY_TO?: string;
  IP_HASH_SALT: string;
}

const MAX_BODY_BYTES = 10 * 1024;

const noControl = (v: string) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F‮]/.test(v);
const text = (min: number, max: number) => z.string().trim().min(min).max(max).refine(noControl);
const email = z.string().trim().toLowerCase().email().max(254);

const TOPICS = ["General enquiry", "Services", "Products & demo", "Partnerships", "Support", "Security report"] as const;
const TIMELINES = ["As soon as possible", "Within 1 month", "1 to 3 months", "3 to 6 months", "Planning only"] as const;
const BUDGETS = ["Under PHP 500,000", "PHP 500,000 to 2M", "PHP 2M to 10M", "Above PHP 10M", "Not sure yet"] as const;

const contactSchema = z
  .object({
    name: text(2, 100),
    email,
    company: text(0, 120).optional(),
    topic: z.enum(TOPICS),
    message: text(10, 2000),
    consent: z.literal(true),
    followUps: z.boolean().optional(), // optional, unticked by default: send me the follow-up emails
  })
  .strict();

const quoteSchema = z
  .object({
    interests: z.array(text(1, 120)).min(1).max(8),
    description: text(20, 2000),
    timeline: z.enum(TIMELINES),
    location: text(0, 120).optional(),
    budget: z.enum(BUDGETS),
    name: text(2, 100),
    email,
    company: text(0, 120).optional(),
    phone: z.string().trim().max(30).regex(/^[+()\-.\s0-9]*$/).optional(),
    consent: z.literal(true),
    followUps: z.boolean().optional(),
  })
  .strict();

const newsletterSchema = z.object({ email }).strict();

const envelope = z.object({
  kind: z.enum(["contact", "quote", "newsletter"]),
  data: z.record(z.string(), z.unknown()),
  turnstileToken: z.string().min(1).max(4096),
  startedAt: z.number().int(),
  website: z.string().max(200).optional(), // honeypot
});

function corsHeaders(origin: string | null, env: Env): Record<string, string> {
  const allowed = env.ALLOWED_ORIGINS.split(",").map((o) => o.trim());
  const ok = origin && allowed.includes(origin);
  return {
    "Access-Control-Allow-Origin": ok ? origin : allowed[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

const SECURITY_HEADERS: Record<string, string> = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-site",
};

function json(body: unknown, status: number, origin: string | null, env: Env, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...SECURITY_HEADERS, ...corsHeaders(origin, env), ...extra },
  });
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function renderEmail(kind: string, data: Record<string, unknown>): { subject: string; html: string; text: string; replyTo?: string } {
  const rows = Object.entries(data).map(([k, v]) => [k, Array.isArray(v) ? v.join(", ") : String(v ?? "")] as const);
  const html =
    `<h2 style="font-family:sans-serif">New ${esc(kind)} submission</h2>` +
    `<table style="font-family:sans-serif;border-collapse:collapse">` +
    rows.map(([k, v]) => `<tr><td style="padding:6px 12px;border:1px solid #ddd"><b>${esc(k)}</b></td><td style="padding:6px 12px;border:1px solid #ddd;white-space:pre-wrap">${esc(v)}</td></tr>`).join("") +
    `</table>`;
  const plain = rows.map(([k, v]) => `${k}: ${v}`).join("\n");
  const subjectName = kind === "quote" ? "Quote request" : kind === "contact" ? "Contact message" : "Newsletter signup";
  return {
    subject: `[tophcomm.systems] ${subjectName}${data.name ? ` from ${String(data.name).slice(0, 60)}` : ""}`,
    html,
    text: plain,
    replyTo: typeof data.email === "string" ? data.email : undefined,
  };
}

async function sendEmail(kind: string, data: Record<string, unknown>, env: Env): Promise<string | null> {
  const mail = renderEmail(kind, data);
  return sendMail(env, mail);
}

export default {
  async fetch(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
    const origin = request.headers.get("Origin");
    const url = new URL(request.url);
    const allowed = env.ALLOWED_ORIGINS.split(",").map((o) => o.trim());

    // Console API (published config, images, Access-protected admin endpoints).
    const api = await handleApi(request, env, ctx);
    if (api) return api;

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin, env) });
    }
    if (url.pathname === "/health") {
      return json({ ok: true, mail: mailConfigured(env), analytics: Boolean(env.DB), chat: chatReady(env), followups: followReady(env) }, 200, origin, env);
    }
    if (request.method !== "POST" || url.pathname !== "/submit") {
      return json({ ok: false }, 404, origin, env);
    }
    // Browsers always send Origin on cross-origin POST. Reject anything else.
    if (!origin || !allowed.includes(origin)) {
      return json({ ok: false, error: "origin" }, 403, origin, env);
    }
    if (!(request.headers.get("Content-Type") ?? "").toLowerCase().startsWith("application/json")) {
      return json({ ok: false, error: "type" }, 415, origin, env);
    }
    const declared = Number(request.headers.get("Content-Length") ?? "0");
    if (declared > MAX_BODY_BYTES) return json({ ok: false, error: "size" }, 413, origin, env);

    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) return json({ ok: false, error: "size" }, 413, origin, env);

    let parsedEnvelope: z.infer<typeof envelope>;
    try {
      parsedEnvelope = envelope.parse(JSON.parse(raw));
    } catch {
      return json({ ok: false, error: "bad_request" }, 400, origin, env);
    }

    const ip = request.headers.get("CF-Connecting-IP") ?? "0.0.0.0";

    // Honeypot: pretend success so bots learn nothing.
    if (parsedEnvelope.website && parsedEnvelope.website.length > 0) {
      return json({ ok: true }, 200, origin, env);
    }
    // Time-trap: humans take longer than MIN_FILL_MS (default 3s) to complete a form.
    const minFill = Number(env.MIN_FILL_MS) || 3000;
    const elapsed = Date.now() - parsedEnvelope.startedAt;
    if (elapsed < minFill || elapsed > 1000 * 60 * 60 * 24) {
      return json({ ok: false, error: "too_fast" }, 400, origin, env);
    }

    if (await rateLimited(ip, env)) {
      return json({ ok: false, error: "rate" }, 429, origin, env, { "Retry-After": "3600" });
    }

    if (!(await verifyTurnstile(parsedEnvelope.turnstileToken, ip, env))) {
      return json({ ok: false, error: "spam_check" }, 403, origin, env);
    }

    let data: Record<string, unknown>;
    try {
      if (parsedEnvelope.kind === "contact") data = contactSchema.parse(parsedEnvelope.data);
      else if (parsedEnvelope.kind === "quote") data = quoteSchema.parse(parsedEnvelope.data);
      else data = newsletterSchema.parse(parsedEnvelope.data);
    } catch {
      return json({ ok: false, error: "invalid" }, 422, origin, env);
    }

    if (parsedEnvelope.kind === "newsletter") {
      // Store only the email (key) with a timestamp; deduplicated by key.
      await env.FORMS_KV.put(`nl:${data.email as string}`, new Date().toISOString());
    }

    const failedCode = await sendEmail(parsedEnvelope.kind, data, env);
    if (failedCode) {
      // Log only the form kind and the mail provider's status code. Never log submitted personal data.
      console.error(JSON.stringify({ event: "mail_failed", kind: parsedEnvelope.kind, code: failedCode }));
      // A short code (for example mail_403 = sender domain not verified) helps diagnosis and reveals nothing sensitive.
      return json({ ok: false, error: failedCode }, 502, origin, env);
    }
    // The team has been told. Now answer the visitor (and enrol them only if they ticked the box). Never blocks or fails the form.
    if (parsedEnvelope.kind !== "newsletter") {
      await defer(ctx, afterSubmit(env, {
        kind: parsedEnvelope.kind,
        name: String(data.name ?? ""),
        email: String(data.email ?? ""),
        topic: typeof data.topic === "string" ? data.topic : undefined,
        followUps: data.followUps === true,
      }));
    }
    return json({ ok: true }, 200, origin, env);
  },
  // Daily job: clean-up of old analytics rows, then the follow-up sequence.
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(purgeOld(env).then(() => undefined, () => undefined));
    ctx.waitUntil(runSequences(env).then(() => undefined, () => undefined));
  },
} satisfies ExportedHandler<Env>;
