import { useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { contactSchema, TOPICS, type ContactValues } from "@/lib/validation";
import { submitForm } from "@/lib/forms";
import { sanitizeText } from "@/lib/security";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Textarea } from "@/components/ui/form-controls";
import { Select } from "@/components/ui/select";
import { Turnstile, type TurnstileHandle } from "@/components/Turnstile";
import { FollowUpsOptIn } from "@/components/forms/FollowUpsOptIn";

export function ContactForm() {
  const [params] = useSearchParams();
  const initialTopic = TOPICS.find((t) => t === params.get("topic")) ?? undefined;
  const [token, setToken] = useState("");
  const [armed, setArmed] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const startedAt = useRef(Date.now());
  const ts = useRef<TurnstileHandle>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: { topic: initialTopic, company: "", message: "" },
    mode: "onTouched",
  });

  const onSubmit = async (values: ContactValues) => {
    if (!token) {
      setResult({ ok: false, message: "Please wait a moment for the spam check to finish, then send again." });
      return;
    }
    const clean = {
      ...values,
      name: sanitizeText(values.name, 100),
      company: sanitizeText(values.company ?? "", 120),
      message: sanitizeText(values.message, 2000),
    };
    const res = await submitForm("contact", clean, token, { startedAt: startedAt.current, honeypot });
    setResult(res);
    if (res.ok) reset();
    ts.current?.reset();
  };

  if (result?.ok) {
    return (
      <div role="status" className="glass-card flex flex-col items-start gap-4 p-8">
        <CheckCircle2 className="h-10 w-10 text-primary" aria-hidden="true" />
        <h2 className="text-2xl font-semibold text-foreground">Message sent</h2>
        <p className="font-light text-muted-foreground">{result.message}</p>
        <Button variant="outline" onClick={() => setResult(null)}>
          Send another message
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      onFocusCapture={() => setArmed(true)}
      className="glass-card space-y-5 p-6 md:p-8"
      aria-label="Contact form"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="c-name">Name *</Label>
          <Input id="c-name" autoComplete="name" aria-invalid={!!errors.name} aria-describedby={errors.name ? "c-name-err" : undefined} {...register("name")} />
          <FieldError id="c-name-err" message={errors.name?.message} />
        </div>
        <div>
          <Label htmlFor="c-email">Work email *</Label>
          <Input id="c-email" type="email" inputMode="email" autoComplete="email" aria-invalid={!!errors.email} aria-describedby={errors.email ? "c-email-err" : undefined} {...register("email")} />
          <FieldError id="c-email-err" message={errors.email?.message} />
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="c-company">Company</Label>
          <Input id="c-company" autoComplete="organization" {...register("company")} />
          <FieldError id="c-company-err" message={errors.company?.message} />
        </div>
        <div>
          <Label htmlFor="c-topic">Topic *</Label>
          <Select id="c-topic" defaultValue={initialTopic ?? ""} aria-invalid={!!errors.topic} aria-describedby={errors.topic ? "c-topic-err" : undefined} {...register("topic")}>
            <option value="" disabled>
              Select a topic
            </option>
            {TOPICS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
          <FieldError id="c-topic-err" message={errors.topic?.message} />
        </div>
      </div>

      <div>
        <Label htmlFor="c-message">How can we help? *</Label>
        <Textarea id="c-message" rows={6} maxLength={2000} aria-invalid={!!errors.message} aria-describedby={errors.message ? "c-message-err" : undefined} {...register("message")} />
        <FieldError id="c-message-err" message={errors.message?.message} />
      </div>

      {/* Honeypot */}
      <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="c-website">Website</label>
        <input id="c-website" tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
      </div>

      <div>
        <label className="flex cursor-pointer items-start gap-3 text-sm font-light text-muted-foreground">
          <input type="checkbox" className="mt-1 h-4 w-4 accent-[hsl(var(--primary))]" aria-invalid={!!errors.consent} {...register("consent")} />
          <span>
            I agree to the processing of my details to respond to this enquiry, as described in the{" "}
            <Link to="/privacy" className="text-primary underline underline-offset-4">
              privacy policy
            </Link>
            .
          </span>
        </label>
        <FieldError id="c-consent-err" message={errors.consent?.message} />
      </div>

      <FollowUpsOptIn {...register("followUps")} />

      <Turnstile ref={ts} active={armed} onToken={setToken} />

      {result && !result.ok && (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {result.message}
        </p>
      )}

      <Button type="submit" size="xl" variant="hero" disabled={isSubmitting} className="w-full sm:w-auto">
        {isSubmitting ? <Loader2 className="animate-spin" /> : <Send />} Send message
      </Button>
    </form>
  );
}
