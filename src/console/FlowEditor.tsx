import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useConsole } from "./ctx";
import { Card, SelectField, TextField, Toggle } from "./ui";
import { loadFlow, saveFlow, type FlowOption, type FlowQuestion, type FlowSettings, type FlowState } from "./flowApi";

const uid = () => Math.random().toString(36).slice(2, 8);
const blankOption = (): FlowOption => ({ id: `o${uid()}`, label: "", answer: "", afterHours: "", topic: "", next: "", handoff: false });
const blankQuestion = (): FlowQuestion => ({ id: `q${uid()}`, text: "", options: [blankOption()] });
const same = (a: FlowSettings, b: FlowSettings) => JSON.stringify(a) === JSON.stringify(b);

function OptionEditor({ o, i, count, topics, questions, ownId, onChange, onMove, onRemove }: {
  o: FlowOption; i: number; count: number; topics: string[]; questions: FlowQuestion[]; ownId: string;
  onChange: (p: Partial<FlowOption>) => void; onMove: (d: -1 | 1) => void; onRemove: () => void;
}) {
  return (
    <li className="space-y-3 rounded-md border border-border bg-muted/30 p-3" data-testid="flow-option">
      <TextField label={`Button ${i + 1}`} value={o.label} onChange={(v) => onChange({ label: v })} max={60} hint="What the visitor taps." />
      <TextField label="Answer" value={o.answer} onChange={(v) => onChange({ answer: v })} multiline max={700} hint="Shown in the chat. Page paths such as /services become links." />
      <TextField label="Answer when we are closed (optional)" value={o.afterHours} onChange={(v) => onChange({ afterHours: v })} multiline max={700}
        hint="Used while an away notice or the after-hours rule from the Follow-ups tab applies. Write {{nextOpen}} for the next opening time, or {{backOn}} for the date an away notice ends." />
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField label="Contact form topic" value={o.topic} onChange={(v) => onChange({ topic: v })}
          options={[{ value: "", label: "None" }, ...topics.map((t) => ({ value: t, label: t }))]}
          hint="The topic is chosen for the visitor when they open the form. The matching topic reply from Follow-ups is then sent to them." />
        <SelectField label="Then ask" value={o.next} onChange={(v) => onChange({ next: v })}
          options={[{ value: "", label: "Nothing more" }, ...questions.filter((q) => q.id !== ownId).map((q, n) => ({ value: q.id, label: q.text.trim() ? q.text.slice(0, 40) : `Question ${n + 1}` }))]}
          hint="Another question to show after the answer." />
      </div>
      <Toggle label="Offer to connect the visitor with the team" checked={o.handoff} onChange={(v) => onChange({ handoff: v })} hint="Opens the message form in the chat and a link to the contact form." />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="ghost" size="sm" disabled={i === 0} onClick={() => onMove(-1)} aria-label={`Move button ${i + 1} up`}>Move up</Button>
        <Button type="button" variant="ghost" size="sm" disabled={i === count - 1} onClick={() => onMove(1)} aria-label={`Move button ${i + 1} down`}>Move down</Button>
        <Button type="button" variant="ghost" size="sm" onClick={onRemove}>Remove button</Button>
      </div>
    </li>
  );
}

/** Console > AI employee > Guided questions: the buttons Toph shows first, with answers that change after hours. */
export function FlowEditor() {
  const { notify } = useConsole();
  const [state, setState] = useState<FlowState | null>(null);
  const [form, setForm] = useState<FlowSettings | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await loadFlow();
    if (r.ok) { setState(r.state); setForm(r.state.settings); setError(""); } else setError(r.message);
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (error) return <Card><h2 className="text-base font-semibold text-foreground">Guided questions</h2><p role="alert" className="text-sm text-destructive">{error}</p></Card>;
  if (!state || !form) return <Card><h2 className="text-base font-semibold text-foreground">Guided questions</h2><p role="status" className="text-sm text-muted-foreground">Loading…</p></Card>;

  const dirty = !same(form, state.settings);
  const { questions: maxQ, options: maxO } = state.limits;
  const setQ = (qi: number, p: Partial<FlowQuestion>) => setForm({ ...form, questions: form.questions.map((q, n) => (n === qi ? { ...q, ...p } : q)) });
  const setO = (qi: number, oi: number, p: Partial<FlowOption>) => setQ(qi, { options: form.questions[qi].options.map((o, n) => (n === oi ? { ...o, ...p } : o)) });
  const moveQ = (qi: number, d: -1 | 1) => { const a = [...form.questions]; const t = a[qi]; a[qi] = a[qi + d]; a[qi + d] = t; setForm({ ...form, questions: a }); };
  const moveO = (qi: number, oi: number, d: -1 | 1) => { const a = [...form.questions[qi].options]; const t = a[oi]; a[oi] = a[oi + d]; a[oi + d] = t; setQ(qi, { options: a }); };

  const save = async () => {
    setBusy(true);
    const saved = await saveFlow(form);
    setBusy(false);
    if (saved) {
      setState({ ...state, settings: saved }); setForm(saved);
      const dropped = form.questions.length - saved.questions.length;
      notify(dropped > 0 ? `Saved. ${dropped} empty question${dropped === 1 ? " was" : "s were"} left out. Visitors see the change within a minute.` : "Saved. Visitors see the change within a minute.", "ok");
    } else notify("Could not save. Sign in again and retry.", "error");
  };

  return (
    <Card>
      <h2 className="text-base font-semibold text-foreground">Guided questions</h2>
      <p className="text-sm font-light text-muted-foreground" data-testid="flow-now">
        Right now it is {state.now.manila}. {state.now.closed ? `The chat is using the closed wording (${state.now.rule ?? "closed"}).` : "The chat is using the normal wording."} Opening hours and away notices are set in the Follow-ups tab, and the same rules choose the wording here.
      </p>
      <Toggle label="Show guided questions in the chat" checked={form.enabled} onChange={(v) => setForm({ ...form, enabled: v })} hint="When off, Toph shows only the starter questions above and the typing box." />
      <TextField label="Short line under the greeting (optional)" value={form.intro} onChange={(v) => setForm({ ...form, intro: v })} max={200} />

      <ol className="space-y-4" data-testid="flow-questions">
        {form.questions.map((q, qi) => (
          <li key={q.id} className="space-y-3 rounded-md border border-border p-4" data-testid="flow-question">
            <TextField label={`Question ${qi + 1}${qi === 0 ? " (shown first)" : ""}`} value={q.text} onChange={(v) => setQ(qi, { text: v })} max={200} />
            <ul className="space-y-3">
              {q.options.map((o, oi) => (
                <OptionEditor key={o.id} o={o} i={oi} count={q.options.length} topics={state.topics} questions={form.questions} ownId={q.id}
                  onChange={(p) => setO(qi, oi, p)} onMove={(d) => moveO(qi, oi, d)} onRemove={() => setQ(qi, { options: q.options.filter((_, n) => n !== oi) })} />
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" disabled={q.options.length >= maxO} onClick={() => setQ(qi, { options: [...q.options, blankOption()] })} data-testid="flow-add-option">Add a button{q.options.length >= maxO ? ` (most ${maxO})` : ""}</Button>
              <Button type="button" variant="ghost" size="sm" disabled={qi === 0} onClick={() => moveQ(qi, -1)} aria-label={`Move question ${qi + 1} up`}>Move question up</Button>
              <Button type="button" variant="ghost" size="sm" disabled={qi === form.questions.length - 1} onClick={() => moveQ(qi, 1)} aria-label={`Move question ${qi + 1} down`}>Move question down</Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setForm({ ...form, questions: form.questions.filter((_, n) => n !== qi) })}>Remove question</Button>
            </div>
          </li>
        ))}
      </ol>
      {form.questions.length === 0 && <p className="text-sm font-light text-muted-foreground">There are no questions, so the chat shows only the typing box. Add one to start.</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" disabled={form.questions.length >= maxQ} onClick={() => setForm({ ...form, questions: [...form.questions, blankQuestion()] })} data-testid="flow-add-question">Add a question{form.questions.length >= maxQ ? ` (most ${maxQ})` : ""}</Button>
        <Button type="button" onClick={() => void save()} disabled={busy || !dirty} data-testid="flow-save">{busy ? "Saving" : "Save guided questions"}</Button>
        {dirty && <span className="text-xs text-muted-foreground">Unsaved changes. Questions with no text, or buttons with no label or answer, are left out when you save.</span>}
      </div>
    </Card>
  );
}
