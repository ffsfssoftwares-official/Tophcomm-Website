import { z } from "zod";

// Zod 4 probes `new Function()` to JIT-compile validators. Our CSP forbids eval, so opt out explicitly:
// validation behaves identically and no CSP violation is raised.
z.config({ jitless: true });

/** Shared validation. The Cloudflare Worker re-validates with an equivalent schema (never trust the client). */

const noControlChars = (v: string) =>
  // eslint-disable-next-line no-control-regex
  !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(v);

const text = (min: number, max: number, label: string) =>
  z
    .string({ error: (issue) => (issue.input === undefined ? `${label} is required` : undefined) })
    .trim()
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`)
    .refine(noControlChars, `${label} contains invalid characters`);

export const emailField = z
  .string({ error: (issue) => (issue.input === undefined ? "Email is required" : undefined) })
  .trim()
  .toLowerCase()
  .email("Enter a valid email address")
  .max(254, "Email is too long");

const phoneField = z
  .string()
  .trim()
  .max(30, "Phone number is too long")
  .regex(/^[+()\-.\s0-9]*$/, "Use digits, spaces and + ( ) - only")
  .optional()
  .or(z.literal(""));

export const TOPICS = ["General enquiry", "Services", "Products & demo", "Partnerships", "Support", "Security report"] as const;

export const contactSchema = z.object({
  name: text(2, 100, "Name"),
  email: emailField,
  company: text(0, 120, "Company").optional().or(z.literal("")),
  topic: z.enum(TOPICS, { error: "Choose a topic" }),
  message: text(10, 2000, "Message"),
  consent: z.literal(true, { error: "Please accept the privacy notice to continue" }),
  followUps: z.boolean().optional(),
});
export type ContactValues = z.infer<typeof contactSchema>;

export const TIMELINES = ["As soon as possible", "Within 1 month", "1 to 3 months", "3 to 6 months", "Planning only"] as const;
export const BUDGETS = ["Under PHP 500,000", "PHP 500,000 to 2M", "PHP 2M to 10M", "Above PHP 10M", "Not sure yet"] as const;

export const quoteInterestSchema = z.object({
  interests: z.array(z.string()).min(1, "Select at least one service or product").max(8),
});
export const quoteScopeSchema = z.object({
  description: text(20, 2000, "Project description"),
  timeline: z.enum(TIMELINES, { error: "Choose a timeline" }),
  location: text(0, 120, "Location").optional().or(z.literal("")),
});
export const quoteBudgetSchema = z.object({
  budget: z.enum(BUDGETS, { error: "Choose a budget range" }),
});
export const quoteContactSchema = z.object({
  name: text(2, 100, "Name"),
  email: emailField,
  company: text(0, 120, "Company").optional().or(z.literal("")),
  phone: phoneField,
  consent: z.literal(true, { error: "Please accept the privacy notice to continue" }),
  followUps: z.boolean().optional(),
});

export const quoteSchema = z.object({
  ...quoteInterestSchema.shape,
  ...quoteScopeSchema.shape,
  ...quoteBudgetSchema.shape,
  ...quoteContactSchema.shape,
});
export type QuoteValues = z.infer<typeof quoteSchema>;

export const newsletterSchema = z.object({ email: emailField });
