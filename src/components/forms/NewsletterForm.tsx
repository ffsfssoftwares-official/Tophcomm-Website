import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Input } from "@/components/ui/form-controls";
import { Button } from "@/components/ui/button";
import { Turnstile, type TurnstileHandle } from "@/components/Turnstile";
import { newsletterSchema } from "@/lib/validation";
import { submitForm } from "@/lib/forms";

/** Compact footer signup. Cloudflare Turnstile loads only after the visitor engages with the footer. */
export function NewsletterForm({ active }: { active: boolean }) {
  const [email, setEmail] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [token, setToken] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [message, setMessage] = useState("");
  const startedAt = useRef(Date.now());
  const ts = useRef<TurnstileHandle>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = newsletterSchema.safeParse({ email });
    if (!parsed.success) {
      setStatus("error");
      setMessage(parsed.error.issues[0]?.message ?? "Enter a valid email address");
      return;
    }
    if (!token) {
      setStatus("error");
      setMessage("Please wait for the spam check to finish, then try again.");
      return;
    }
    setStatus("sending");
    const res = await submitForm("newsletter", parsed.data, token, { startedAt: startedAt.current, honeypot });
    setStatus(res.ok ? "done" : "error");
    setMessage(res.ok ? "You are on the list. Thank you." : res.message);
    if (res.ok) setEmail("");
    ts.current?.reset();
  }

  if (status === "done") {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-primary">
        <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> {message}
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-sm" aria-label="Newsletter signup">
      <div className="flex gap-2">
        <label htmlFor="nl-email" className="sr-only">
          Email address
        </label>
        <Input
          id="nl-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@company.com"
          value={email}
          maxLength={254}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={status === "error" ? true : undefined}
          aria-describedby={status === "error" ? "nl-msg" : undefined}
        />
        <Button type="submit" size="icon" aria-label="Subscribe" disabled={status === "sending"} className="shrink-0">
          <ArrowRight />
        </Button>
      </div>
      {/* Honeypot: hidden from people and assistive tech, bots fill it in. */}
      <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="nl-website">Website</label>
        <input id="nl-website" tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
      </div>
      <Turnstile ref={ts} active={active} onToken={setToken} className="mt-2" />
      {status === "error" && (
        <p id="nl-msg" role="alert" className="mt-2 text-xs text-destructive">
          {message}
        </p>
      )}
      <p className="mt-2 text-[11px] font-light text-muted-foreground">
        By subscribing you agree to receive occasional emails, as described in our{" "}
        <Link to="/privacy#only-needed" className="underline underline-offset-2 hover:text-foreground">privacy policy</Link>. Unsubscribe anytime. No tracking cookies.
      </p>
    </form>
  );
}
