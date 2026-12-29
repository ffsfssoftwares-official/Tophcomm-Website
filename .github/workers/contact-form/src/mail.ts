/**
 * Outbound mail for the Worker. Two routes, tried in this order:
 *
 *  1. Cloudflare Email Routing (the `MAIL` send_email binding). No third-party account or key. It can only deliver to
 *     addresses verified as Email Routing destinations, so it sends to NOTIFY_TO (the verified Gmail inbox).
 *  2. Resend (only when RESEND_API_KEY is set). Used as a fallback.
 *
 * sendMail returns null when the mail was accepted, otherwise a short, non-sensitive code for diagnosis.
 */
import { EmailMessage } from "cloudflare:email";

export interface MailEnv {
  MAIL?: { send(message: EmailMessage): Promise<void> };
  MAIL_FROM?: string;
  MAIL_TO?: string;
  NOTIFY_TO?: string;
  RESEND_API_KEY?: string;
}
export interface Mail { subject: string; text: string; html?: string; replyTo?: string }

export const mailConfigured = (env: MailEnv): boolean => Boolean(env.MAIL || env.RESEND_API_KEY);

const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ").trim();
const b64 = (s: string): string => {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
};
const wrap76 = (s: string) => s.replace(/(.{76})/g, "$1\r\n");
const word = (s: string) => `=?UTF-8?B?${b64(oneLine(s))}?=`;

/** Builds a plain-text UTF-8 message. Header values are stripped of line breaks so nothing can inject headers. */
export function buildMime(from: string, fromName: string, to: string, mail: Mail): string {
  const domain = from.split("@")[1] || "localhost";
  const headers = [
    `From: ${word(fromName)} <${oneLine(from)}>`,
    `To: ${oneLine(to)}`,
    ...(mail.replyTo ? [`Reply-To: ${oneLine(mail.replyTo)}`] : []),
    `Subject: ${word(mail.subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${domain}>`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
  ];
  return `${headers.join("\r\n")}\r\n\r\n${wrap76(b64(mail.text))}\r\n`;
}

async function viaBinding(env: MailEnv, mail: Mail): Promise<string | null> {
  const from = env.MAIL_FROM || "";
  const to = (env.NOTIFY_TO || "").split(",")[0].trim();
  if (!env.MAIL || !from || !to) return "mail_not_set_up";
  try {
    await env.MAIL.send(new EmailMessage(from, to, buildMime(from, "Tophcomm Forms", to, mail)));
    return null;
  } catch (e) {
    const m = String((e as Error)?.message ?? e).toLowerCase();
    if (m.includes("verified") || m.includes("destination")) return "mail_unverified_inbox";
    if (m.includes("domain") || m.includes("sender") || m.includes("from")) return "mail_sender";
    return "mail_send_failed";
  }
}

async function viaResend(env: MailEnv, mail: Mail): Promise<string | null> {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM || !env.MAIL_TO) return "mail_not_set_up";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: `Tophcomm Forms <${env.MAIL_FROM}>`,
        to: env.MAIL_TO.split(",").map((a) => a.trim()).filter(Boolean),
        reply_to: mail.replyTo,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
      }),
    });
    return res.ok ? null : `mail_${res.status}`;
  } catch {
    return "mail_unreachable";
  }
}

export async function sendMail(env: MailEnv, mail: Mail): Promise<string | null> {
  if (!mailConfigured(env)) return "mail_not_set_up";
  let code: string | null = "mail_not_set_up";
  if (env.MAIL) {
    code = await viaBinding(env, mail);
    if (code === null) return null;
  }
  if (env.RESEND_API_KEY) {
    const r = await viaResend(env, mail);
    if (r === null) return null;
    // Report the first route's reason when it was configured; otherwise Resend's.
    if (!env.MAIL) code = r;
  }
  return code;
}
