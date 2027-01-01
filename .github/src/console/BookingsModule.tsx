import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useConsole } from "./ctx";
import { Card, Panel, SelectField, TextField, Toggle } from "./ui";
import { cancelBooking, loadBookings, saveBookingSettings, type BookingSettings, type BookingState } from "./bookingApi";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const hours = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => String(from + i));
const hourLabel = (h: string) => `${h.padStart(2, "0")}:00`;
const norm = (s: BookingSettings) => JSON.stringify({ ...s, days: [...s.days].sort() });

export function BookingsModule() {
  const { notify } = useConsole();
  const [state, setState] = useState<BookingState | null>(null);
  const [form, setForm] = useState<BookingSettings | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState("");

  const load = useCallback(async () => {
    const r = await loadBookings();
    if (r.ok) { setState(r.state); setForm(r.state.settings); setError(""); } else setError(r.message);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const lead = "Visitors pick a free time on the website and you get an email with their details. Hours and rules apply at once, with no publish step. If you add a Cal.com link under Integrations, that calendar is shown instead.";
  if (error) return <Panel title="Bookings" lead={lead}><p role="alert" className="text-sm text-destructive">{error}</p></Panel>;
  if (!state || !form) return <Panel title="Bookings" lead={lead}><p role="status" className="text-sm text-muted-foreground">Loading…</p></Panel>;

  const set = <K extends keyof BookingSettings>(k: K, v: BookingSettings[K]) => setForm({ ...form, [k]: v });
  const dirty = norm(form) !== norm(state.settings);
  const toggleDay = (d: number) => set("days", form.days.includes(d) ? form.days.filter((x) => x !== d) : [...form.days, d].sort());
  const num = (k: "noticeHours" | "horizonDays" | "maxPerDay", v: string) => set(k, Number(v.replace(/\D/g, "")) || 0);

  const save = async () => {
    setBusy(true);
    const saved = await saveBookingSettings(form);
    setBusy(false);
    if (saved) { setState({ ...state, settings: saved }); setForm(saved); notify("Saved. The calendar on the website updates at once.", "ok"); } else notify("Could not save. Sign in again and retry.", "error");
  };
  const cancel = async (key: string) => {
    if (confirming !== key) { setConfirming(key); return; }
    setConfirming("");
    if (await cancelBooking(key)) { notify("Booking cancelled and the time is free again. Email the visitor to let them know.", "ok"); await load(); } else notify("Could not cancel. Sign in again and retry.", "error");
  };

  return (
    <Panel title="Bookings" lead={lead}>
      <Card>
        <Toggle label="Accept bookings on the website" checked={form.enabled} onChange={(v) => set("enabled", v)} hint="When off, the Book a call button falls back to the email option." />
        <TextField label="Name of the call" value={form.title} onChange={(v) => set("title", v)} max={60} />
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-foreground">Days you take calls ({state.tzLabel})</legend>
          <div className="flex flex-wrap gap-3">
            {DAYS.map((d, i) => (
              <label key={d} className="flex items-center gap-2 text-sm text-foreground"><input type="checkbox" checked={form.days.includes(i)} onChange={() => toggleDay(i)} /> {d}</label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="First call starts at" value={String(form.startHour)} onChange={(v) => set("startHour", Number(v))} options={hours(0, 22).map((h) => ({ value: h, label: hourLabel(h) }))} />
          <SelectField label="Last call ends by" value={String(form.endHour)} onChange={(v) => set("endHour", Number(v))} options={hours(1, 24).map((h) => ({ value: h, label: hourLabel(h) }))} />
          <SelectField label="Length of a call" value={String(form.durationMin)} onChange={(v) => set("durationMin", Number(v))} options={["15", "30", "45", "60", "90", "120"].map((m) => ({ value: m, label: `${m} minutes` }))} />
          <SelectField label="Gap between calls" value={String(form.bufferMin)} onChange={(v) => set("bufferMin", Number(v))} options={["0", "10", "15", "30", "45", "60"].map((m) => ({ value: m, label: `${m} minutes` }))} />
          <TextField label="Notice needed (hours)" value={String(form.noticeHours)} onChange={(v) => num("noticeHours", v)} hint="0 to 168. Visitors cannot book sooner than this." />
          <TextField label="How far ahead (days)" value={String(form.horizonDays)} onChange={(v) => num("horizonDays", v)} hint="1 to 60." />
          <TextField label="Most calls in one day" value={String(form.maxPerDay)} onChange={(v) => num("maxPerDay", v)} hint="1 to 24." />
        </div>
        <div className="flex items-center gap-3">
          <Button type="button" data-testid="booking-save" disabled={!dirty || busy} onClick={() => void save()}>{busy ? "Saving…" : "Save settings"}</Button>
          {dirty && <span className="text-xs text-muted-foreground">Unsaved changes</span>}
        </div>
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-foreground">Upcoming bookings</h2>
        {state.bookings.length === 0 ? <p className="text-sm text-muted-foreground" data-testid="booking-empty">No bookings yet. Each new one is emailed to you with the visitor as the reply address.</p> : (
          <ul className="space-y-3" data-testid="booking-list">
            {state.bookings.map((b) => (
              <li key={b.key} className="rounded-md border border-border p-4">
                <p className="text-sm font-medium text-foreground">{b.host}</p>
                <p className="text-xs text-muted-foreground">{new Date(b.start).toLocaleString()} your time, {b.durationMin} minutes, reference {b.ref}</p>
                <p className="mt-2 text-sm text-foreground">{b.name} · <a className="underline underline-offset-4" href={`mailto:${b.email}`}>{b.email}</a></p>
                {b.topic && <p className="text-sm text-muted-foreground">Topic: {b.topic}</p>}
                {b.notes && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{b.notes}</p>}
                <div className="mt-3"><Button type="button" variant={confirming === b.key ? "destructive" : "outline"} size="sm" onClick={() => void cancel(b.key)}>{confirming === b.key ? "Press again to cancel" : "Cancel booking"}</Button></div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </Panel>
  );
}
