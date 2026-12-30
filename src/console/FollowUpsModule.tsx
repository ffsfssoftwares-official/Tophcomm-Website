import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useConsole } from "./ctx";
import { Card, Panel, TextField, Toggle } from "./ui";
import { loadFollowUps, removeFollowPerson, saveFollowSettings, testFollow, type FuSettings, type FuState, type FuStep, type FuTemplate } from "./followApi";

const lead = "An instant reply when someone writes to you, a confirmation when they book a call, and an optional short series for people who tick the box. Changes apply at once, with no publish step. Nothing is sent until the email service is connected and the main switch below is on.";
const VARS = "Placeholders you can use: {{firstName}} {{topic}} {{when}} {{minutes}} {{site}}. Plain text only. Sequence emails get an unsubscribe link added automatically.";
const norm = (s: FuSettings) => JSON.stringify(s);
const REASON: Record<string, string> = {
  resend_not_set: "The email service is not connected yet. Run FIX-FORM.bat -FixFormResend (or the new GROWTH-SETUP.bat) once to add the Resend key.",
  v_401: "Resend refused the key. Create a new one and run the launcher again.",
  v_403: "Resend refused the sender. Verify tophcomm.systems in Resend, then try again.",
  v_422: "Resend did not accept the sender address. Check it ends with @tophcomm.systems.",
  v_429: "Resend's daily limit is used up. Try again tomorrow.",
};
const why = (code?: string) => (code && REASON[code]) || (code ? `It failed with code ${code}.` : "It failed.");

function TemplateEditor({ title, hint, value, onChange, onTest, testing, dirty }: { title: string; hint: string; value: FuTemplate; onChange: (t: FuTemplate) => void; onTest: () => void; testing: boolean; dirty: boolean }) {
  return (
    <Card>
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      <Toggle label="Send this email" checked={value.enabled} onChange={(v) => onChange({ ...value, enabled: v })} hint={hint} />
      <TextField label="Subject" value={value.subject} onChange={(v) => onChange({ ...value, subject: v })} max={150} />
      <TextField label="Message" value={value.body} onChange={(v) => onChange({ ...value, body: v })} multiline max={4000} hint={VARS} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="sm" disabled={testing || dirty} onClick={onTest}>{testing ? "Sending…" : "Send me a test"}</Button>
        {dirty && <span className="text-xs text-muted-foreground">Save first. The test sends the saved wording, to your own address only.</span>}
      </div>
    </Card>
  );
}

export function FollowUpsModule() {
  const { notify } = useConsole();
  const [state, setState] = useState<FuState | null>(null);
  const [form, setForm] = useState<FuSettings | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState("");

  const load = useCallback(async () => {
    const r = await loadFollowUps();
    if (r.ok) { setState(r.state); setForm(r.state.settings); setError(""); } else setError(r.message);
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (error) return <Panel title="Follow-ups" lead={lead}><p role="alert" className="text-sm text-destructive">{error}</p></Panel>;
  if (!state || !form) return <Panel title="Follow-ups" lead={lead}><p role="status" className="text-sm text-muted-foreground">Loading…</p></Panel>;

  const dirty = norm(form) !== norm(state.settings);
  const set = <K extends keyof FuSettings>(k: K, v: FuSettings[K]) => setForm({ ...form, [k]: v });
  const steps = form.sequence.steps;
  const setStep = (i: number, p: Partial<FuStep>) => set("sequence", { ...form.sequence, steps: steps.map((s, n) => (n === i ? { ...s, ...p } : s)) });

  const save = async () => {
    setBusy(true);
    const saved = await saveFollowSettings(form);
    setBusy(false);
    if (saved) { setState({ ...state, settings: saved }); setForm(saved); notify("Saved. New enquiries use this wording straight away.", "ok"); } else notify("Could not save. Sign in again and retry.", "error");
  };
  const test = async (which: "autoReply" | "bookingConfirm" | "step", index?: number) => {
    setTesting(`${which}${index ?? ""}`);
    const r = await testFollow(which, index);
    setTesting("");
    if (r.ok) notify(`Test sent to ${r.to}. Check the inbox and the spam folder.`, "ok");
    else notify(r.error === "no_such_step" ? "Save the new step first, then test it." : why(r.code ?? r.error), "error");
  };
  const remove = async (id: string) => {
    if (await removeFollowPerson(id)) { notify("Removed from the series.", "ok"); await load(); } else notify("Could not remove. Sign in again and retry.", "error");
  };

  return (
    <Panel title="Follow-ups" lead={lead}>
      <Card>
        <Toggle label="Send follow-up emails" checked={form.enabled} onChange={(v) => set("enabled", v)} hint="Main switch. Off means no email goes to visitors, whatever is set below." />
        {!state.ready && <p role="status" data-testid="fu-notready" className="rounded-md border border-border bg-secondary px-4 py-3 text-sm text-foreground">The email service is not connected, so nothing can be sent yet. Run GROWTH-SETUP.bat (or FIX-FORM.bat -FixFormResend) once and paste the Resend key at its hidden prompt.</p>}
        <p className="text-sm text-muted-foreground" data-testid="fu-today">Sent today: {state.today.sent} of {state.today.cap}. People waiting in the series: {state.waiting}.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label="Sender name" value={form.fromName} onChange={(v) => set("fromName", v)} max={60} />
          <TextField label="Sender address" value={form.fromAddress} onChange={(v) => set("fromAddress", v)} hint="Must end with @tophcomm.systems." />
          <TextField label="Replies go to" value={form.replyTo} onChange={(v) => set("replyTo", v)} hint="Your mailbox, for example hello@tophcomm.systems." />
        </div>
      </Card>

      <TemplateEditor title="Instant reply" hint="Sent right after someone uses the contact form or quote wizard. At most one per address per day." value={form.autoReply} onChange={(t) => set("autoReply", t)} onTest={() => void test("autoReply")} testing={testing === "autoReply"} dirty={dirty} />
      <TemplateEditor title="Booking confirmation" hint="Sent when someone books a call, with a calendar file attached." value={form.bookingConfirm} onChange={(t) => set("bookingConfirm", t)} onTest={() => void test("bookingConfirm")} testing={testing === "bookingConfirm"} dirty={dirty} />

      <Card>
        <h2 className="text-base font-semibold text-foreground">Follow-up series</h2>
        <Toggle label="Send the series" checked={form.sequence.enabled} onChange={(v) => set("sequence", { ...form.sequence, enabled: v })} hint="Only people who tick the optional box on a form or booking are enrolled. Emails go out once a day, around 11:17 Philippine time." />
        <ol className="space-y-4">
          {steps.map((st, i) => (
            <li key={i} className="space-y-3 rounded-md border border-border p-4" data-testid="fu-step">
              <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
                <TextField label={`Step ${i + 1}: send on day`} value={String(st.day)} onChange={(v) => setStep(i, { day: Math.min(60, Number(v.replace(/\D/g, "")) || 0) })} hint="Days after sign-up, 1 to 60." />
                <TextField label="Subject" value={st.subject} onChange={(v) => setStep(i, { subject: v })} max={150} />
              </div>
              <TextField label="Message" value={st.body} onChange={(v) => setStep(i, { body: v })} multiline max={4000} />
              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" variant="outline" size="sm" disabled={!!testing || dirty} onClick={() => void test("step", i)}>{testing === `step${i}` ? "Sending…" : "Send me a test"}</Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => set("sequence", { ...form.sequence, steps: steps.filter((_, n) => n !== i) })}>Remove step</Button>
              </div>
            </li>
          ))}
        </ol>
        {steps.length < 6 && <Button type="button" variant="outline" size="sm" data-testid="fu-add" onClick={() => set("sequence", { ...form.sequence, steps: [...steps, { day: Math.min(60, (steps.at(-1)?.day ?? 0) + 4), subject: "New step", body: "Hi {{firstName}},\n\n" }] })}>Add a step</Button>}
      </Card>

      <div className="flex items-center gap-3">
        <Button type="button" data-testid="fu-save" disabled={!dirty || busy} onClick={() => void save()}>{busy ? "Saving…" : "Save changes"}</Button>
        {dirty && <span className="text-xs text-muted-foreground">Unsaved changes</span>}
        <Button type="button" variant="ghost" size="sm" onClick={() => setForm(state.defaults)}>Restore the suggested wording</Button>
      </div>

      <Card>
        <h2 className="text-base font-semibold text-foreground">People in the series</h2>
        {state.people.length === 0 ? <p className="text-sm text-muted-foreground" data-testid="fu-empty">Nobody yet. People appear here after they tick the box on a form. Their details are deleted when the series ends or they unsubscribe.</p> : (
          <ul className="space-y-2" data-testid="fu-people">
            {state.people.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm">
                <span className="text-foreground">{p.name || "—"} · {p.email}</span>
                <span className="text-xs text-muted-foreground">Next: step {p.step + 1}, {new Date(p.due).toLocaleDateString()}{p.fails ? `, ${p.fails} failed` : ""}</span>
                <Button type="button" variant="ghost" size="sm" onClick={() => void remove(p.id)}>Remove</Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {state.today.log.length > 0 && (
        <Card>
          <h2 className="text-base font-semibold text-foreground">Latest sends</h2>
          <ul className="space-y-1 text-xs text-muted-foreground" data-testid="fu-log">
            {state.today.log.map((l, i) => <li key={i}>{new Date(l.at).toLocaleTimeString()} · {l.kind} · {l.to} · {l.code === "ok" ? "sent" : why(l.code)}</li>)}
          </ul>
        </Card>
      )}
    </Panel>
  );
}
