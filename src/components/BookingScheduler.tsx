import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarPlus, CheckCircle2, Loader2 } from "lucide-react";
import { ENV, SITE } from "@/config";
import { track } from "@/lib/track";
import { sanitizeText } from "@/lib/security";
import { Button } from "@/components/ui/button";
import { Turnstile, type TurnstileHandle } from "@/components/Turnstile";
import { FollowUpsOptIn } from "@/components/forms/FollowUpsOptIn";

interface SlotData { title: string; durationMin: number; tzLabel: string; slots: string[] }
interface Done { ref: string; start: string; end: string; title: string; notified: boolean }

const TOPICS = ["Discovery call", "Business process automation", "Service automation", "System solutions", "ERP and software", "Telecom delivery", "Cybersecurity", "Something else"];
const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const dayLabel = (d: Date) => new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" }).format(d);
const timeLabel = (d: Date) => new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(d);
const field = "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring";

const icsEscape = (v: string) => v.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const stamp = (iso: string) => iso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");
function icsFile(d: Done): string {
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Tophcomm Systems//Booking//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:${d.ref}@tophcomm.systems`, `DTSTAMP:${stamp(new Date().toISOString())}`, `DTSTART:${stamp(d.start)}`, `DTEND:${stamp(d.end)}`,
    `SUMMARY:${icsEscape(`${d.title} with Tophcomm Systems`)}`, `DESCRIPTION:${icsEscape(`We will email the meeting link to you. Questions: ${SITE.emails.sales}`)}`, "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
}

/** Built-in booking calendar. Times arrive as UTC instants and are shown in the visitor's own time zone. */
export function BookingScheduler({ onClose }: { onClose?: () => void }) {
  const [data, setData] = useState<SlotData | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [day, setDay] = useState("");
  const [slot, setSlot] = useState("");
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [topic, setTopic] = useState(TOPICS[0]); const [notes, setNotes] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [followUps, setFollowUps] = useState(false);
  const [consent, setConsent] = useState(false);
  const [token, setToken] = useState("");
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const startedAt = useRef(Date.now());
  const ts = useRef<TurnstileHandle>(null);
  const tz = useMemo(() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return ""; } }, []);

  const load = useCallback(async () => {
    setState("loading");
    try {
      const res = await fetch(`${ENV.formsEndpoint}/api/booking/slots`, { mode: "cors", credentials: "omit" });
      const j = await res.json();
      if (!res.ok || !j?.ok || !j.enabled || !Array.isArray(j.slots)) { setState("error"); return; }
      const slots = (j.slots as unknown[]).filter((x): x is string => typeof x === "string" && !Number.isNaN(Date.parse(x)));
      setData({ title: String(j.title ?? "Discovery call").slice(0, 60), durationMin: Number(j.durationMin) || 30, tzLabel: String(j.tzLabel ?? "").slice(0, 60), slots });
      setState("ready");
    } catch { setState("error"); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const days = useMemo(() => {
    const m = new Map<string, { label: string; slots: string[] }>();
    for (const s of data?.slots ?? []) {
      const d = new Date(s); const k = dayKey(d);
      if (!m.has(k)) m.set(k, { label: dayLabel(d), slots: [] });
      m.get(k)!.slots.push(s);
    }
    return [...m.entries()].map(([key, v]) => ({ key, ...v }));
  }, [data]);
  const current = days.find((d) => d.key === day) ?? days[0];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slot) { setError("Pick a time first."); return; }
    if (!consent) { setError("Please tick the box to agree to the use of your details."); return; }
    if (!token) { setError("Please wait a moment for the spam check to finish, then press Book again."); return; }
    setBusy(true); setError("");
    try {
      const res = await fetch(`${ENV.formsEndpoint}/api/booking/book`, {
        method: "POST", mode: "cors", credentials: "omit", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slot, name: sanitizeText(name, 80), email: email.trim(), topic, notes: sanitizeText(notes, 1000), consent: true, followUps, turnstileToken: token, startedAt: startedAt.current, website: honeypot }),
      });
      let j: Record<string, unknown> | null = null;
      try { j = await res.json(); } catch { /* no body */ }
      if (res.ok && j?.ok) {
        setDone({ ref: String(j.ref ?? ""), start: String(j.start ?? slot), end: String(j.end ?? slot), title: String(j.title ?? data?.title ?? "Call"), notified: j.notified !== false });
        track("booking_done");
      } else if (res.status === 409) { setError("That time was just taken. Here are the times that are still free."); setSlot(""); await load(); }
      else if (res.status === 429) setError("Too many bookings from this connection. Please try again later or email us.");
      else if (res.status === 422) setError("Please check your name and email address.");
      else setError(`We could not book that time. Please email ${SITE.emails.sales}.${typeof j?.error === "string" && /^[a-z0-9_]{2,24}$/.test(j.error) ? ` (code: ${j.error})` : ""}`);
    } catch { setError(`We could not reach the server. Please email ${SITE.emails.sales}.`); }
    setBusy(false); ts.current?.reset();
  };

  if (done) {
    const when = new Date(done.start);
    const gcal = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`${done.title} with Tophcomm Systems`)}&dates=${stamp(done.start)}/${stamp(done.end)}&details=${encodeURIComponent(`We will email the meeting link. Questions: ${SITE.emails.sales}`)}`;
    return (
      <div role="status" data-testid="booking-confirm" className="space-y-4 px-6 pb-6">
        <CheckCircle2 className="h-9 w-9 text-primary" aria-hidden="true" />
        <h3 className="text-xl font-semibold text-foreground">You are booked</h3>
        <p className="font-light text-foreground">{done.title}: <strong>{new Intl.DateTimeFormat(undefined, { dateStyle: "full", timeStyle: "short" }).format(when)}</strong>{tz ? ` (${tz})` : ""}</p>
        <p className="font-light text-muted-foreground">
          {done.notified ? `Our team has your request and will email the meeting link to ${email.trim()}.` : `Your time is held. If you do not hear from us within one business day, email ${SITE.emails.sales}.`} Check your spam folder if you do not see it.
          Reference {done.ref}. To change the time, reply to our email or write to {SITE.emails.sales}.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="outline" onClick={() => { const url = URL.createObjectURL(new Blob([icsFile(done)], { type: "text/calendar" })); const a = document.createElement("a"); a.href = url; a.download = "tophcomm-call.ics"; a.click(); window.setTimeout(() => URL.revokeObjectURL(url), 2000); }}>
            <CalendarPlus /> Add to calendar (.ics)
          </Button>
          <Button asChild variant="outline"><a href={gcal} target="_blank" rel="noopener noreferrer">Google Calendar</a></Button>
          {onClose && <Button type="button" onClick={onClose}>Close</Button>}
        </div>
      </div>
    );
  }

  if (state === "loading") return <p role="status" className="px-6 pb-6 text-sm text-muted-foreground" data-testid="booking-loading">Loading free times…</p>;
  if (state === "error" || !data) return (
    <div className="space-y-3 px-6 pb-6" data-testid="booking-fallback">
      <p className="font-light text-muted-foreground">We could not load the calendar. Email us two or three times that suit you, with your time zone, and we will confirm.</p>
      <div className="flex flex-wrap gap-3"><Button asChild><a href={`mailto:${SITE.emails.sales}?subject=${encodeURIComponent("Discovery call request")}`}>Email {SITE.emails.sales}</a></Button><Button type="button" variant="outline" onClick={() => void load()}>Try again</Button></div>
    </div>
  );
  if (days.length === 0) return (
    <div className="space-y-3 px-6 pb-6" data-testid="booking-none">
      <p className="font-light text-muted-foreground">There are no free times in the next few weeks. Email us and we will find one.</p>
      <Button asChild><a href={`mailto:${SITE.emails.sales}?subject=${encodeURIComponent("Discovery call request")}`}>Email {SITE.emails.sales}</a></Button>
    </div>
  );

  return (
    <form onSubmit={submit} className="space-y-5 px-6 pb-6" data-testid="booking-form" noValidate>
      <p className="text-sm font-light text-muted-foreground">
        {data.title}, {data.durationMin} minutes. Times are shown in your time zone{tz ? ` (${tz})` : ""}. Our calendar runs on {data.tzLabel}.
      </p>
      <div role="group" aria-label="Choose a day" className="flex gap-2 overflow-x-auto pb-1">
        {days.map((d) => (
          <button key={d.key} type="button" data-testid="booking-day" aria-pressed={current?.key === d.key} onClick={() => { setDay(d.key); setSlot(""); }}
            className={`shrink-0 rounded-md border px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring ${current?.key === d.key ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}>
            {d.label}
          </button>
        ))}
      </div>
      <div role="group" aria-label={`Choose a time on ${current?.label ?? ""}`} className="flex flex-wrap gap-2">
        {(current?.slots ?? []).map((s) => (
          <button key={s} type="button" data-testid="booking-slot" aria-pressed={slot === s} onClick={() => { setSlot(s); setArmed(true); setError(""); }}
            className={`rounded-md border px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring ${slot === s ? "border-primary bg-primary text-primary-foreground" : "border-border text-foreground hover:border-primary"}`}>
            {timeLabel(new Date(s))}
          </button>
        ))}
      </div>
      {slot && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm text-foreground">Your name<input className={`${field} mt-1`} value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} autoComplete="name" /></label>
          <label className="text-sm text-foreground">Email<input className={`${field} mt-1`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={120} autoComplete="email" /></label>
          <label className="text-sm text-foreground sm:col-span-2">What is it about?
            <select className={`${field} mt-1`} value={topic} onChange={(e) => setTopic(e.target.value)}>{TOPICS.map((t) => <option key={t}>{t}</option>)}</select>
          </label>
          <label className="text-sm text-foreground sm:col-span-2">Anything we should know? (optional)<textarea className={`${field} mt-1 min-h-[80px]`} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} /></label>
          <label className="flex cursor-pointer items-start gap-3 text-sm font-light text-muted-foreground sm:col-span-2">
            <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-[hsl(var(--primary))]" checked={consent} onChange={(e) => setConsent(e.target.checked)} data-testid="booking-consent" />
            <span>I agree to the use of my details to arrange this call, as described in the <Link to="/privacy" className="text-primary underline underline-offset-4">privacy policy</Link>.</span>
          </label>
          <div className="sm:col-span-2"><FollowUpsOptIn checked={followUps} onChange={(e) => setFollowUps(e.target.checked)} /></div>
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Website<input tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} /></label></div>
        </div>
      )}
      <Turnstile ref={ts} active={armed} onToken={setToken} />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy || !slot || !name.trim() || !email.trim() || !consent}>{busy ? <Loader2 className="animate-spin" /> : null} Book this time</Button>
        <p className="text-xs font-light text-muted-foreground">We use your details only to arrange this call.</p>
      </div>
    </form>
  );
}
