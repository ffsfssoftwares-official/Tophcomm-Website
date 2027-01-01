import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Star } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Link, useSearchParams } from "react-router-dom";
import { z } from "zod";
import { Seo } from "@/components/Seo";
import { PageHeader } from "@/components/PageHeader";
import { Turnstile, type TurnstileHandle } from "@/components/Turnstile";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Skeleton, Textarea } from "@/components/ui/form-controls";
import { checkInvite, submitReview, type InviteCheck } from "@/lib/reviews";
import { sanitizeText } from "@/lib/security";
import { cn } from "@/lib/utils";

const schema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(80, "Please keep your name under 80 characters"),
  role: z.string().trim().max(80, "Please keep this under 80 characters").optional(),
  company: z.string().trim().max(100, "Please keep this under 100 characters").optional(),
  rating: z.number({ error: "Please choose a star rating" }).int().min(1, "Please choose a star rating").max(5),
  text: z.string().trim().min(20, "Please write at least 20 characters").max(1000, "Please keep your review under 1000 characters"),
  consent: z.literal(true, { error: "Please agree to publish your review to continue" }),
});
type Values = z.infer<typeof schema>;

const WORDS = ["Poor", "Fair", "Good", "Very good", "Excellent"];

export default function ReviewSubmit() {
  const [params] = useSearchParams();
  const token = params.get("t") ?? "";
  const [invite, setInvite] = useState<InviteCheck | null>(null);
  const [armed, setArmed] = useState(false);
  const [tsToken, setTsToken] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const startedAt = useRef(Date.now());
  const ts = useRef<TurnstileHandle>(null);

  useEffect(() => {
    let alive = true;
    checkInvite(token).then((r) => { if (alive) setInvite(r); });
    return () => { alive = false; };
  }, [token]);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", role: "", company: "", text: "" },
    mode: "onTouched",
  });

  useEffect(() => {
    if (invite?.ok && invite.kind === "company") setValue("company", invite.label);
    if (invite?.ok && invite.kind === "individual") setValue("name", invite.label);
  }, [invite, setValue]);

  const onSubmit = async (v: Values) => {
    if (!tsToken) {
      setResult({ ok: false, message: "Please wait a moment for the spam check to finish, then send again." });
      return;
    }
    const res = await submitReview(
      {
        token,
        name: sanitizeText(v.name, 80),
        role: sanitizeText(v.role ?? "", 80),
        company: sanitizeText(v.company ?? "", 100),
        rating: v.rating,
        text: sanitizeText(v.text, 1000),
        consent: true,
      },
      tsToken,
      { startedAt: startedAt.current, honeypot },
    );
    setResult(res);
    ts.current?.reset();
  };

  return (
    <>
      <Seo title="Write a review" description="Share your experience working with Tophcomm Systems and FS Softwares." path="/review" noindex />
      <PageHeader
        title="Write a review"
        lead="Thank you for working with us. Your words help the next client decide, and we publish them exactly as you write them after a short approval."
        crumbs={[{ label: "Write a review" }]}
      />
      <section className="container-x pb-24">
        {invite === null && <Skeleton className="h-64 max-w-2xl" />}

        {invite && !invite.ok && (
          <div role="alert" className="glass-card max-w-2xl p-8">
            <h2 className="text-xl font-semibold text-foreground">This review link is not valid</h2>
            <p className="mt-2 font-light text-muted-foreground">
              It may have been used already, or it has expired. Each link works once. Ask your contact at Tophcomm Systems for a new one.
            </p>
            <Button asChild className="mt-5"><Link to="/contact">Contact us</Link></Button>
          </div>
        )}

        {invite?.ok && result?.ok && (
          <div role="status" className="glass-card flex max-w-2xl flex-col items-start gap-3 p-8">
            <CheckCircle2 className="h-10 w-10 text-primary" aria-hidden="true" />
            <h2 className="text-2xl font-semibold text-foreground">Review received</h2>
            <p className="font-light text-muted-foreground">{result.message}</p>
            <Button asChild variant="outline"><Link to="/">Back to the home page</Link></Button>
          </div>
        )}

        {invite?.ok && !result?.ok && (
          <form
            onSubmit={handleSubmit(onSubmit)}
            onFocusCapture={() => setArmed(true)}
            noValidate
            className="glass-card max-w-2xl space-y-5 p-6 sm:p-8"
            aria-label="Review form"
          >
            <p className="text-sm font-light text-muted-foreground">
              Reviewing as <span className="font-medium text-foreground">{invite.label}</span>
            </p>

            <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
              <label>
                Website
                <input type="text" tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
              </label>
            </div>

            <fieldset>
              <legend className="mb-2 text-sm font-medium text-foreground">Your rating</legend>
              <Controller
                control={control}
                name="rating"
                render={({ field }) => (
                  <div className="flex items-center gap-1" role="radiogroup" aria-label="Star rating" aria-describedby={errors.rating ? "rating-err" : undefined}>
                    {[1, 2, 3, 4, 5].map((n) => {
                      const on = (field.value ?? 0) >= n;
                      return (
                        <button
                          key={n}
                          type="button"
                          role="radio"
                          aria-checked={field.value === n}
                          aria-label={`${n} ${n === 1 ? "star" : "stars"}, ${WORDS[n - 1]}`}
                          onClick={() => field.onChange(n)}
                          className="rounded-md p-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          <Star className={cn("h-8 w-8 transition-colors", on ? "fill-primary text-primary" : "text-muted-foreground/50")} aria-hidden="true" />
                        </button>
                      );
                    })}
                    <span className="ml-2 text-sm font-light text-muted-foreground" aria-live="polite">
                      {field.value ? WORDS[field.value - 1] : ""}
                    </span>
                  </div>
                )}
              />
              <FieldError id="rating-err" message={errors.rating?.message} />
            </fieldset>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <Label htmlFor="rv-name">Your name</Label>
                <Input id="rv-name" autoComplete="name" aria-invalid={!!errors.name} aria-describedby={errors.name ? "rv-name-err" : undefined} {...register("name")} />
                <FieldError id="rv-name-err" message={errors.name?.message} />
              </div>
              <div>
                <Label htmlFor="rv-role">Your role (optional)</Label>
                <Input id="rv-role" autoComplete="organization-title" aria-invalid={!!errors.role} aria-describedby={errors.role ? "rv-role-err" : undefined} {...register("role")} />
                <FieldError id="rv-role-err" message={errors.role?.message} />
              </div>
            </div>

            <div>
              <Label htmlFor="rv-company">Company (optional)</Label>
              <Input id="rv-company" autoComplete="organization" aria-invalid={!!errors.company} aria-describedby={errors.company ? "rv-company-err" : undefined} {...register("company")} />
              <FieldError id="rv-company-err" message={errors.company?.message} />
            </div>

            <div>
              <Label htmlFor="rv-text">Your review</Label>
              <Textarea
                id="rv-text"
                rows={6}
                placeholder="What did we do for you, and how did it go?"
                aria-invalid={!!errors.text}
                aria-describedby={errors.text ? "rv-text-err" : undefined}
                {...register("text")}
              />
              <FieldError id="rv-text-err" message={errors.text?.message} />
            </div>

            <div>
              <label className="flex items-start gap-3 text-sm font-light text-muted-foreground">
                <input type="checkbox" className="mt-1 h-4 w-4 accent-[hsl(var(--primary))]" aria-describedby={errors.consent ? "rv-consent-err" : undefined} {...register("consent")} />
                <span>
                  I agree that Tophcomm Systems may publish this review with my name, role and company on tophcomm.systems. See the{" "}
                  <Link to="/privacy" className="text-primary underline underline-offset-4">privacy policy</Link>.
                </span>
              </label>
              <FieldError id="rv-consent-err" message={errors.consent?.message} />
            </div>

            <Turnstile ref={ts} active={armed} onToken={setTsToken} />

            {result && !result.ok && (
              <p role="alert" className="text-sm text-destructive">{result.message}</p>
            )}

            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Sending…" : "Send review"}</Button>
          </form>
        )}
      </section>
    </>
  );
}
