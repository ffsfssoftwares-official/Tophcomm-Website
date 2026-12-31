import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useConsole } from "./ctx";
import { Card, Panel, SelectField, TextField, Toggle } from "./ui";
import { FlowEditor } from "./FlowEditor";
import { loadAi, saveAi, testAi, type AiSettings, type AiState } from "./insightsApi";

const pad = (p: string[]) => [0, 1, 2, 3].map((i) => p[i] ?? "");
const norm = (s: AiSettings) => JSON.stringify({ ...s, prompts: s.prompts.map((x) => x.trim()).filter(Boolean) });

const Ready = ({ ok, label }: { ok: boolean; label: string }) => (
  <li className="flex items-center gap-2 text-sm"><span aria-hidden="true">{ok ? "●" : "○"}</span><span className={ok ? "text-foreground" : "text-muted-foreground"}>{label}: {ok ? "ready" : "not set up"}</span></li>
);

export function AiModule() {
  const { notify } = useConsole();
  const [state, setState] = useState<AiState | null>(null);
  const [form, setForm] = useState<AiSettings | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("What do you offer?");
  const [answer, setAnswer] = useState<{ reply: string; handoff: boolean; provider: string; ms: number } | null>(null);
  const [asking, setAsking] = useState(false);
  const [testError, setTestError] = useState("");

  const load = useCallback(async () => {
    const r = await loadAi();
    if (r.ok) { setState(r.state); setForm({ ...r.state.settings, prompts: pad(r.state.settings.prompts) }); setError(""); } else setError(r.message);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const lead = "Toph answers visitors on the website from your real services and products, collects enquiries and hands over to you. Changes here go live within a minute, with no publish step.";
  if (error) return <Panel title="AI employee" lead={lead}><p role="alert" className="text-sm text-destructive">{error}</p></Panel>;
  if (!state || !form) return <Panel title="AI employee" lead={lead}><p role="status" className="text-sm text-muted-foreground">Loading…</p></Panel>;

  const set = <K extends keyof AiSettings>(k: K, v: AiSettings[K]) => setForm({ ...form, [k]: v });
  const dirty = norm(form) !== norm(state.settings);
  const prompts = pad(form.prompts);
  const setPrompt = (i: number, v: string) => { const p = [...prompts]; p[i] = v; set("prompts", p); };

  const save = async () => {
    setBusy(true);
    const saved = await saveAi({ ...form, prompts: form.prompts.map((p) => p.trim()).filter(Boolean) });
    setBusy(false);
    if (saved) { setState({ ...state, settings: saved }); setForm({ ...saved, prompts: pad(saved.prompts) }); notify("Saved. Toph updates within a minute.", "ok"); } else notify("Could not save. Sign in again and retry.", "error");
  };
  const ask = async () => {
    setAsking(true); setTestError(""); setAnswer(null);
    const r = await testAi(q);
    setAsking(false);
    if (r.ok) setAnswer(r); else setTestError(r.error === "ai_not_set_up" ? "No AI service is connected. Run ADD-AI-ANALYTICS.bat." : r.error === "ai_unavailable" ? "The AI service did not answer. If this keeps happening, the model may have been retired: clear the Model field to use the default, or enter a current Workers AI model." : "That did not work.");
  };

  const { ready, usage } = state;
  return (
    <Panel title="AI employee" lead={lead}>
      <Card>
        <h2 className="text-base font-semibold text-foreground">Status</h2>
        <ul className="space-y-1" data-testid="ai-ready">
          <Ready ok={ready.brain} label={ready.claude ? "Brain (Claude)" : "Brain (Cloudflare Workers AI)"} />
          <Ready ok={ready.database} label="Usage database" />
          <Ready ok={ready.mail} label="Hand-over email" />
        </ul>
        {(!ready.brain || !ready.database) && <p className="text-sm font-light text-muted-foreground">Double-click <strong>ADD-AI-ANALYTICS.bat</strong> to set up what is missing. Toph stays hidden on the website until the brain and database are ready.</p>}
        <dl className="grid gap-3 text-sm sm:grid-cols-4" data-testid="ai-usage">
          <div><dt className="text-xs font-light text-muted-foreground">Answers in 24 hours</dt><dd className="text-xl font-semibold text-foreground">{usage.today}</dd></div>
          <div><dt className="text-xs font-light text-muted-foreground">Answers in 7 days</dt><dd className="text-xl font-semibold text-foreground">{usage.week}</dd></div>
          <div><dt className="text-xs font-light text-muted-foreground">Chats started (7 days)</dt><dd className="text-xl font-semibold text-foreground">{usage.sessions}</dd></div>
          <div><dt className="text-xs font-light text-muted-foreground">Hand-overs to you (7 days)</dt><dd className="text-xl font-semibold text-foreground">{usage.leads}</dd></div>
        </dl>
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-foreground">Settings</h2>
        <Toggle label="Show the AI assistant on the website" checked={form.enabled} onChange={(v) => set("enabled", v)} hint="Off removes the chat button for every visitor within a minute." />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Name" value={form.name} onChange={(v) => set("name", v)} max={30} />
          <SelectField label="Tone" value={form.tone} onChange={(v) => set("tone", v)} options={[{ value: "professional", label: "Professional" }, { value: "friendly", label: "Friendly" }, { value: "concise", label: "Very brief" }]} />
        </div>
        <TextField label="Greeting" value={form.greeting} onChange={(v) => set("greeting", v)} max={300} multiline />
        <div className="grid gap-3 sm:grid-cols-2">
          {prompts.map((p, i) => <TextField key={i} label={`Suggested question ${i + 1}`} value={p} onChange={(v) => setPrompt(i, v)} max={80} />)}
        </div>
        <TextField label="Extra knowledge and rules" value={form.knowledge} onChange={(v) => set("knowledge", v)} max={4000} multiline hint="Anything Toph should know that is not on the website: how you work, who you serve, what to ask for. Toph treats this as true, so do not put secrets here. It never invents prices, clients or partners." />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label="Answers per day, whole site" type="number" value={String(form.dailyCap)} onChange={(v) => set("dailyCap", Number(v) || 0)} hint="10 to 5000. Protects the free tier." />
          <TextField label="Answers per visitor per hour" type="number" value={String(form.hourlyCap)} onChange={(v) => set("hourlyCap", Number(v) || 0)} hint="3 to 200." />
          <TextField label="Model (optional)" value={form.model} onChange={(v) => set("model", v)} placeholder={state.defaultModel} hint="Leave empty to use the default. Only a Cloudflare Workers AI model id such as @cf/meta/..." />
        </div>
        <div className="flex items-center gap-3">
          <Button type="button" onClick={() => void save()} disabled={busy || !dirty} data-testid="ai-save">{busy ? "Saving" : "Save and go live"}</Button>
          {dirty && <span className="text-xs font-light text-muted-foreground">You have unsaved changes.</span>}
        </div>
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-foreground">Try Toph</h2>
        <p className="text-sm font-light text-muted-foreground">Uses the saved settings. Test questions do not count against the visitor limits and are not stored.</p>
        <TextField label="Question" value={q} onChange={setQ} max={600} />
        <div><Button type="button" variant="outline" onClick={() => void ask()} disabled={asking || !q.trim()} data-testid="ai-test">{asking ? "Asking" : "Ask"}</Button></div>
        {testError && <p role="alert" className="text-sm text-destructive">{testError}</p>}
        {answer && (
          <div className="rounded-md border border-border bg-secondary p-3 text-sm" data-testid="ai-answer">
            <p className="whitespace-pre-wrap text-foreground">{answer.reply}</p>
            <p className="mt-2 text-xs font-light text-muted-foreground">{answer.provider} · {answer.ms} ms{answer.handoff ? " · offers to connect the visitor with you" : ""}</p>
          </div>
        )}
      </Card>

      <FlowEditor />

      <Card>
        <h2 className="text-base font-semibold text-foreground">Privacy</h2>
        <p className="text-sm font-light text-muted-foreground">Conversations are not stored. Only counts are kept, never message text. If a visitor chooses &ldquo;Talk to a person&rdquo;, you receive their name, email and message by email, with the conversation only if they tick the box. The Privacy and Cookies pages already describe this.</p>
      </Card>
    </Panel>
  );
}
