import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Loader2, Send } from "lucide-react";
import { SERVICES } from "@/data/services";
import { PRODUCTS } from "@/data/products";
import { BUDGETS, TIMELINES, quoteSchema, type QuoteValues } from "@/lib/validation";
import { submitForm } from "@/lib/forms";
import { sanitizeText } from "@/lib/security";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Textarea } from "@/components/ui/form-controls";
import { Select } from "@/components/ui/select";
import { Turnstile, type TurnstileHandle } from "@/components/Turnstile";
import { FollowUpsOptIn } from "@/components/forms/FollowUpsOptIn";
import { cn } from "@/lib/utils";

const STEPS = ["Interest", "Scope", "Budget", "Contact", "Review"] as const;
const STORAGE_KEY = "tophcomm.quote.progress.v1";

type StepFields = (keyof QuoteValues)[];
const STEP_FIELDS: StepFields[] = [
  ["interests"],
  ["description", "timeline", "location"],
  ["budget"],
  ["name", "email", "company", "phone", "consent"],
  [],
];

const OPTIONS = [
  ...SERVICES.map((s) => ({ id: `service:${s.slug}`, label: s.title, group: "Services" as const })),
  ...PRODUCTS.map((p) => ({ id: `product:${p.slug}`, label: p.name, group: "Products" as const })),
];

/** Resolve deep-link params (?interest=slug,slug | ?service= | ?product=) to option ids. */
function interestsFromParams(params: URLSearchParams): string[] {
  const raw = [params.get("interest"), params.get("service"), params.get("product")].filter(Boolean).join(",");
  if (!raw) return [];
  const slugs = raw.split(",").map((s) => s.trim());
  return OPTIONS.filter((o) => slugs.includes(o.id.split(":")[1])).map((o) => o.id);
}

/** Only non-personal progress is persisted (never name, email, phone or company). */
function loadProgress(): Partial<QuoteValues> & { step?: number } {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function QuoteWizard() {
  const [params] = useSearchParams();
  const saved = useMemo(loadProgress, []);
  const deepLinked = useMemo(() => interestsFromParams(params), [params]);
  const [step, setStep] = useState(Math.min(saved.step ?? 0, 3));
  const [token, setToken] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [armed, setArmed] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const startedAt = useRef(Date.now());
  const ts = useRef<TurnstileHandle>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const {
    register,
    handleSubmit,
    trigger,
    watch,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<QuoteValues>({
    resolver: zodResolver(quoteSchema),
    mode: "onTouched",
    defaultValues: {
      interests: deepLinked.length ? deepLinked : saved.interests ?? [],
      description: saved.description ?? "",
      timeline: saved.timeline,
      location: saved.location ?? "",
      budget: saved.budget,
      company: "",
      phone: "",
    },
  });

  const values = watch();

  // Persist non-personal progress for the browser session.
  useEffect(() => {
    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          step,
          interests: values.interests,
          description: values.description,
          timeline: values.timeline,
          location: values.location,
          budget: values.budget,
        }),
      );
    } catch {
      /* storage unavailable: wizard still works */
    }
  }, [step, values.interests, values.description, values.timeline, values.location, values.budget]);

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: false });
  }, [step]);

  const toggleInterest = (id: string) => {
    const current = getValues("interests") ?? [];
    setValue("interests", current.includes(id) ? current.filter((x) => x !== id) : [...current, id], {
      shouldValidate: true,
      shouldDirty: true,
    });
  };

  const next = async () => {
    const ok = await trigger(STEP_FIELDS[step]);
    if (ok) setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const onSubmit = async (v: QuoteValues) => {
    if (!token) {
      setResult({ ok: false, message: "Please wait a moment for the spam check to finish, then submit again." });
      return;
    }
    const clean = {
      ...v,
      description: sanitizeText(v.description, 2000),
      name: sanitizeText(v.name, 100),
      company: sanitizeText(v.company ?? "", 120),
      location: sanitizeText(v.location ?? "", 120),
      phone: sanitizeText(v.phone ?? "", 30),
      interests: v.interests.map((i) => OPTIONS.find((o) => o.id === i)?.label ?? i),
    };
    const res = await submitForm("quote", clean, token, { startedAt: startedAt.current, honeypot });
    setResult(res);
    if (res.ok) {
      try {
        sessionStorage.removeItem(STORAGE_KEY);
      } catch {
        /* ignore */
      }
    }
    ts.current?.reset();
  };

  if (result?.ok) {
    return (
      <div role="status" className="glass-card flex flex-col items-start gap-4 p-8 md:p-10">
        <CheckCircle2 className="h-12 w-12 text-primary" aria-hidden="true" />
        <h2 className="text-2xl font-semibold text-foreground">Request received</h2>
        <p className="max-w-lg font-light text-muted-foreground">{result.message}</p>
        <Button asChild variant="outline">
          <Link to="/">Back to home</Link>
        </Button>
      </div>
    );
  }

  const labelFor = (id: string) => OPTIONS.find((o) => o.id === id)?.label ?? id;

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      onFocusCapture={() => setArmed(true)}
      className="glass-card p-6 md:p-10"
      aria-label="Quote request wizard"
    >
      {/* Progress */}
      <div className="mb-8">
        <div className="mb-3 flex items-center justify-between text-xs uppercase tracking-widest text-muted-foreground">
          <span>
            Step {step + 1} of {STEPS.length}
          </span>
          <span className="text-foreground">{STEPS[step]}</span>
        </div>
        <div
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={step + 1}
          aria-label="Quote progress"
          className="h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
        </div>
        <ol className="mt-3 hidden justify-between text-[11px] uppercase tracking-widest sm:flex">
          {STEPS.map((s, i) => (
            <li key={s} aria-current={i === step ? "step" : undefined} className={cn(i <= step ? "text-primary" : "text-muted-foreground")}>
              {s}
            </li>
          ))}
        </ol>
      </div>

      {/* Step 1: interests */}
      {step === 0 && (
        <fieldset>
          <h2 ref={headingRef} tabIndex={-1} className="mb-1 text-2xl font-semibold text-foreground outline-none">
            What are you interested in?
          </h2>
          <p className="mb-6 text-sm font-light text-muted-foreground">Select everything that applies.</p>
          {(["Services", "Products"] as const).map((group) => (
            <div key={group} className="mb-6">
              <legend className="mb-3 text-xs font-medium uppercase tracking-widest text-muted-foreground">{group}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {OPTIONS.filter((o) => o.group === group).map((o) => {
                  const checked = (values.interests ?? []).includes(o.id);
                  return (
                    <label
                      key={o.id}
                      className={cn(
                        "flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-sm transition-colors",
                        checked ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                      )}
                    >
                      <input type="checkbox" className="sr-only" checked={checked} onChange={() => toggleInterest(o.id)} />
                      <span aria-hidden="true" className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded border", checked ? "border-primary bg-primary text-primary-foreground" : "border-border")}>
                        {checked && <Check className="h-3.5 w-3.5" />}
                      </span>
                      {o.label}
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
          <FieldError id="q-interests-err" message={errors.interests?.message} />
        </fieldset>
      )}

      {/* Step 2: scope */}
      {step === 1 && (
        <div className="space-y-5">
          <h2 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold text-foreground outline-none">
            Tell us about the project
          </h2>
          <div>
            <Label htmlFor="q-desc">Project description *</Label>
            <Textarea id="q-desc" rows={6} maxLength={2000} aria-invalid={!!errors.description} aria-describedby={errors.description ? "q-desc-err" : undefined} {...register("description")} />
            <FieldError id="q-desc-err" message={errors.description?.message} />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <Label htmlFor="q-timeline">Timeline *</Label>
              <Select id="q-timeline" defaultValue={saved.timeline ?? ""} aria-invalid={!!errors.timeline} aria-describedby={errors.timeline ? "q-timeline-err" : undefined} {...register("timeline")}>
                <option value="" disabled>
                  Select a timeline
                </option>
                {TIMELINES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
              <FieldError id="q-timeline-err" message={errors.timeline?.message} />
            </div>
            <div>
              <Label htmlFor="q-location">Project location</Label>
              <Input id="q-location" autoComplete="off" placeholder="City, country" {...register("location")} />
            </div>
          </div>
        </div>
      )}

      {/* Step 3: budget */}
      {step === 2 && (
        <fieldset>
          <h2 ref={headingRef} tabIndex={-1} className="mb-1 text-2xl font-semibold text-foreground outline-none">
            What budget range are you considering?
          </h2>
          <p className="mb-6 text-sm font-light text-muted-foreground">An estimate is fine. It only helps us propose the right scope.</p>
          <legend className="sr-only">Budget range</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {BUDGETS.map((b) => {
              const checked = values.budget === b;
              return (
                <label
                  key={b}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3.5 text-sm transition-colors",
                    checked ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                  )}
                >
                  <input type="radio" value={b} className="sr-only" {...register("budget")} />
                  <span aria-hidden="true" className={cn("h-4 w-4 shrink-0 rounded-full border-2", checked ? "border-primary bg-primary shadow-[inset_0_0_0_3px_hsl(var(--background))]" : "border-border")} />
                  {b}
                </label>
              );
            })}
          </div>
          <FieldError id="q-budget-err" message={errors.budget?.message} />
        </fieldset>
      )}

      {/* Step 4: contact */}
      {step === 3 && (
        <div className="space-y-5">
          <h2 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold text-foreground outline-none">
            How can we reach you?
          </h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <Label htmlFor="q-name">Name *</Label>
              <Input id="q-name" autoComplete="name" aria-invalid={!!errors.name} aria-describedby={errors.name ? "q-name-err" : undefined} {...register("name")} />
              <FieldError id="q-name-err" message={errors.name?.message} />
            </div>
            <div>
              <Label htmlFor="q-email">Work email *</Label>
              <Input id="q-email" type="email" inputMode="email" autoComplete="email" aria-invalid={!!errors.email} aria-describedby={errors.email ? "q-email-err" : undefined} {...register("email")} />
              <FieldError id="q-email-err" message={errors.email?.message} />
            </div>
            <div>
              <Label htmlFor="q-company">Company</Label>
              <Input id="q-company" autoComplete="organization" {...register("company")} />
            </div>
            <div>
              <Label htmlFor="q-phone">Phone</Label>
              <Input id="q-phone" type="tel" inputMode="tel" autoComplete="tel" aria-invalid={!!errors.phone} aria-describedby={errors.phone ? "q-phone-err" : undefined} {...register("phone")} />
              <FieldError id="q-phone-err" message={errors.phone?.message} />
            </div>
          </div>
          <div>
            <label className="flex cursor-pointer items-start gap-3 text-sm font-light text-muted-foreground">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-[hsl(var(--primary))]" aria-invalid={!!errors.consent} {...register("consent")} />
              <span>
                I agree to the processing of my details to prepare a quote, as described in the{" "}
                <Link to="/privacy" className="text-primary underline underline-offset-4">
                  privacy policy
                </Link>
                .
              </span>
            </label>
            <FieldError id="q-consent-err" message={errors.consent?.message} />
          </div>
          <FollowUpsOptIn {...register("followUps")} />
        </div>
      )}

      {/* Step 5: review */}
      {step === 4 && (
        <div>
          <h2 ref={headingRef} tabIndex={-1} className="mb-6 text-2xl font-semibold text-foreground outline-none">
            Review and submit
          </h2>
          <dl className="divide-y divide-border rounded-lg border border-border text-sm">
            {[
              ["Interested in", (values.interests ?? []).map(labelFor).join(", ")],
              ["Description", values.description],
              ["Timeline", values.timeline],
              ["Location", values.location || "Not provided"],
              ["Budget", values.budget],
              ["Contact", `${values.name} · ${values.email}${values.company ? ` · ${values.company}` : ""}`],
            ].map(([k, v]) => (
              <div key={k} className="grid gap-1 p-4 sm:grid-cols-[10rem_1fr]">
                <dt className="text-xs font-medium uppercase tracking-widest text-muted-foreground">{k}</dt>
                <dd className="whitespace-pre-wrap break-words font-light text-foreground/90">{v}</dd>
              </div>
            ))}
          </dl>

          <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
            <label htmlFor="q-website">Website</label>
            <input id="q-website" tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
          </div>

          <Turnstile ref={ts} active={armed} onToken={setToken} className="mt-5" />

          {result && !result.ok && (
            <p role="alert" className="mt-4 rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {result.message}
            </p>
          )}
        </div>
      )}

      {/* Navigation */}
      <div className="mt-10 flex items-center justify-between gap-3">
        <Button type="button" variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
          <ArrowLeft /> Back
        </Button>
        {step < STEPS.length - 1 ? (
          <Button type="button" size="lg" onClick={next}>
            Continue <ArrowRight />
          </Button>
        ) : (
          <Button type="submit" size="lg" disabled={isSubmitting}>
            {isSubmitting ? <Loader2 className="animate-spin" /> : <Send />} Submit request
          </Button>
        )}
      </div>
    </form>
  );
}
