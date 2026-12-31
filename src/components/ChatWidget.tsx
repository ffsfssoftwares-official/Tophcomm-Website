import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Loader2, RotateCcw, Send, UserRound, X } from "lucide-react";
import { ENV, SITE } from "@/config";
import { Button } from "@/components/ui/button";
import { track } from "@/lib/track";
import type { ChatFeature } from "@/lib/features";
import { loadFlow, type Flow, type FlowOption } from "@/lib/flow";
import { TophAvatar, type AvatarState } from "@/components/TophAvatar";

interface Msg { role: "user" | "assistant"; content: string; handoff?: boolean; local?: boolean; topic?: string }

const PAGE = /(?:https?:\/\/(?:www\.)?tophcomm\.systems)?(\/(?:services|products|solutions|insights|projects|about|team|contact|reviews|get-quote|downloads)(?:\/[a-z0-9-]+)?)/gi;
const MAIL = /[a-z0-9._-]+@tophcomm\.systems/gi;

/** Plain text with safe links only: pages of this site and addresses at our own domain. Nothing from the model is ever rendered as HTML. */
function Rich({ text }: { text: string }) {
  const lines = text.split("\n").filter((l, i, a) => l.trim() || (i > 0 && a[i - 1].trim()));
  const items: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => { if (list.length) { items.push(<ul key={`u${items.length}`} className="ml-4 list-disc space-y-0.5">{list.map((l, i) => <li key={i}>{link(l)}</li>)}</ul>); list = []; } };
  for (const l of lines) {
    if (/^\s*[-•]\s+/.test(l)) list.push(l.replace(/^\s*[-•]\s+/, ""));
    else { flush(); if (l.trim()) items.push(<p key={`p${items.length}`}>{link(l)}</p>); }
  }
  flush();
  return <div className="space-y-2">{items}</div>;
}
function link(line: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = new RegExp(`${PAGE.source}|${MAIL.source}`, "gi");
  let last = 0, m: RegExpExecArray | null, k = 0;
  while ((m = re.exec(line))) {
    if (m.index > last) out.push(line.slice(last, m.index));
    out.push(m[1]
      ? <Link key={k++} to={m[1].toLowerCase()} className="text-primary underline underline-offset-2">{m[0].replace(/^https?:\/\/(www\.)?/i, "")}</Link>
      : <a key={k++} href={`mailto:${m[0].toLowerCase()}`} className="text-primary underline underline-offset-2">{m[0]}</a>);
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}

async function post(path: string, body: unknown): Promise<{ status: number; json: any }> { // eslint-disable-line @typescript-eslint/no-explicit-any
  try {
    const res = await fetch(`${ENV.formsEndpoint}${path}`, { method: "POST", mode: "cors", credentials: "omit", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    let json: unknown = null;
    try { json = await res.json(); } catch { /* no body */ }
    return { status: res.status, json };
  } catch { return { status: 0, json: null }; }
}

export default function ChatWidget({ config }: { config: ChatFeature }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [leadOpen, setLeadOpen] = useState(false);
  const [lead, setLead] = useState({ name: "", email: "", message: "", share: false, website: "" });
  const [leadState, setLeadState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const token = useRef("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const opened = useRef(false);
  const [flow, setFlow] = useState<Flow | null>(null);
  const [pendingQ, setPendingQ] = useState<string | null>(null);
  const [talking, setTalking] = useState(false);
  const flowLoaded = useRef(false);

  useEffect(() => { if (open) inputRef.current?.focus(); }, [open]);
  // The guided questions are fetched once, the first time the panel opens, so they cost nothing for visitors who never chat.
  useEffect(() => {
    if (!open || flowLoaded.current) return;
    flowLoaded.current = true;
    void loadFlow().then((f) => { if (f) { setFlow(f); setPendingQ(f.questions[0].id); } });
  }, [open]);
  // Toph "talks" for a moment after each answer.
  useEffect(() => {
    if (!talking) return;
    const t = window.setTimeout(() => setTalking(false), 2200);
    return () => window.clearTimeout(t);
  }, [talking, msgs.length]);
  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight }); }, [msgs, busy, leadOpen, leadState]);

  const returnFocus = useRef(false);
  const close = useCallback(() => { returnFocus.current = true; setOpen(false); }, []);
  // The launcher is not rendered while the panel is open, so focus goes back to it only after it has mounted again.
  useEffect(() => { if (!open && returnFocus.current) { returnFocus.current = false; launcherRef.current?.focus(); } }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close]);

  const getToken = async (force = false): Promise<boolean> => {
    if (token.current && !force) return true;
    const r = await post("/api/chat/session", {});
    if (r.status === 200 && typeof r.json?.token === "string") { token.current = r.json.token; return true; }
    setNote(r.status === 429 ? "You have opened the chat a lot in the last hour. Please try again later, or use the contact page." : "The assistant is not available right now. Please use the contact page.");
    return false;
  };

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && !opened.current) { opened.current = true; track("chat_open"); }
  };

  const ask = async (q: string) => {
    const content = q.trim().slice(0, 600);
    if (!content || busy) return;
    setNote(""); setText("");
    const history: Msg[] = [...msgs, { role: "user", content }];
    setMsgs(history); setBusy(true); setPendingQ(null);
    try {
      if (!(await getToken())) return;
      const turns = history.filter((m) => !m.local).slice(-10).map(({ role, content: c }) => ({ role, content: c }));
      let r = await post("/api/chat", { token: token.current, messages: turns });
      if (r.status === 401 && (await getToken(true))) r = await post("/api/chat", { token: token.current, messages: turns });
      if (r.status === 200 && r.json?.ok) {
        const handoff = r.json.handoff === true;
        setMsgs((m) => [...m, { role: "assistant", content: String(r.json.reply ?? ""), handoff }]);
        setTalking(true);
        track("chat_message");
        if (handoff) track("chat_handoff_offered");
      } else if (r.status === 429) {
        setNote(r.json?.error === "busy" ? "I am very busy right now. Please try again later, or send the team a message." : "That is the most I can answer for now. Please send the team a message and a person will reply.");
        setLeadOpen(true);
      } else {
        setNote("I could not answer just now. You can send the team a message instead.");
      }
    } finally { setBusy(false); }
  };

  const pick = (o: FlowOption) => {
    if (busy) return;
    track("chat_flow");
    setNote("");
    const answer: Msg = { role: "assistant", content: o.answer || (o.handoff ? "Happy to connect you with the team." : "Here you go."), handoff: o.handoff, local: true, topic: o.topic };
    setMsgs((m) => [...m, { role: "user", content: o.label, local: true }, answer]);
    setTalking(true);
    if (o.handoff) setLeadOpen(true);
    setPendingQ(o.next && flow?.questions.some((q) => q.id === o.next) ? o.next : null);
  };
  const restart = () => { if (flow) setPendingQ(flow.questions[0].id); };
  const question = flow && pendingQ ? flow.questions.find((q) => q.id === pendingQ) ?? null : null;
  const avatarState: AvatarState = busy ? "thinking" : talking ? "talking" : "idle";

  const submitLead = async (e: FormEvent) => {
    e.preventDefault();
    if (leadState === "sending") return;
    setLeadState("sending");
    if (!(await getToken())) { setLeadState("error"); return; }
    const turns = msgs.filter((m) => !m.local).slice(-10).map(({ role, content }) => ({ role, content }));
    let r = await post("/api/chat/lead", { token: token.current, name: lead.name, email: lead.email, message: lead.message, shareChat: lead.share, messages: lead.share ? turns : [], website: lead.website });
    if (r.status === 401 && (await getToken(true))) r = await post("/api/chat/lead", { token: token.current, name: lead.name, email: lead.email, message: lead.message, shareChat: lead.share, messages: lead.share ? turns : [], website: lead.website });
    if (r.status === 200 && r.json?.ok) { setLeadState("sent"); track("chat_lead"); } else setLeadState("error");
  };

  const field = "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring";

  return (
    <>
      {!open && (
        <button
          ref={launcherRef}
          type="button"
          onClick={toggle}
          aria-expanded={false}
          aria-controls="chat-panel"
          data-testid="chat-launcher"
          className="fixed bottom-24 right-4 z-[45] flex items-center gap-2 rounded-full border border-border bg-foreground px-4 py-3 text-sm font-medium text-background shadow-xl transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring print:hidden sm:bottom-4"
        >
          <TophAvatar size="sm" />
          Ask {config.name}
        </button>
      )}
      {open && (
        <div
          id="chat-panel"
          role="dialog"
          aria-label={`Chat with ${config.name}, the AI assistant`}
          data-testid="chat-panel"
          className="fixed bottom-4 right-4 z-[62] flex h-[min(34rem,calc(100dvh-2rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-2xl print:hidden"
        >
          <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div className="flex items-center gap-3">
              <TophAvatar size="md" state={avatarState} />
              <div>
                <h2 className="text-sm font-semibold">{config.name}</h2>
                <p className="text-xs font-light text-muted-foreground">{flow?.closed ? "Team offline, I can still help" : `AI assistant for ${SITE.name}`}</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Button type="button" variant="ghost" size="sm" onClick={() => setLeadOpen((v) => !v)} aria-expanded={leadOpen} data-testid="chat-person">
                <UserRound className="h-4 w-4" aria-hidden="true" /> Talk to a person
              </Button>
              <Button type="button" variant="ghost" size="icon" onClick={close} aria-label="Close chat" data-testid="chat-close"><X className="h-4 w-4" aria-hidden="true" /></Button>
            </div>
          </header>

          <div ref={logRef} role="log" aria-live="polite" aria-label="Conversation" className="flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm">
            {msgs.length === 0 && (
              <div className="flex justify-center py-1" data-testid="chat-hero"><TophAvatar size="lg" state={avatarState} /></div>
            )}
            <div className="max-w-[90%] rounded-xl bg-secondary px-3 py-2"><Rich text={config.greeting || `Hi, I'm ${config.name}. How can I help?`} />{flow?.intro && msgs.length === 0 && <p className="mt-2 text-xs font-light text-muted-foreground">{flow.intro}</p>}</div>
            {msgs.length === 0 && !flow && config.prompts.length > 0 && (
              <div className="flex flex-wrap gap-2" aria-label="Suggested questions">
                {config.prompts.map((p) => (
                  <button key={p} type="button" onClick={() => void ask(p)} className="rounded-full border border-border px-3 py-1.5 text-left text-xs hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">{p}</button>
                ))}
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={m.role === "user" ? "ml-auto max-w-[90%] rounded-xl bg-foreground px-3 py-2 text-background" : "max-w-[90%] rounded-xl bg-secondary px-3 py-2"} data-role={m.role}>
                {m.role === "user" ? <p className="whitespace-pre-wrap break-words">{m.content}</p> : <Rich text={m.content} />}
                {m.handoff && !leadOpen && leadState !== "sent" && (
                  <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => setLeadOpen(true)}>Send the team a message</Button>
                )}
                {m.local && m.handoff && m.topic && (
                  <Button asChild size="sm" variant="ghost" className="mt-2">
                    <Link to={`/contact?topic=${encodeURIComponent(m.topic)}`} onClick={close}>Open the contact form <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /></Link>
                  </Button>
                )}
              </div>
            ))}
            {question && !busy && (
              <div className="space-y-2" data-testid="chat-flow">
                <div className="max-w-[90%] rounded-xl bg-secondary px-3 py-2">{question.text}</div>
                <div className="flex flex-wrap gap-2" role="group" aria-label={question.text}>
                  {question.options.map((o) => (
                    <button key={o.id} type="button" onClick={() => pick(o)} data-testid="chat-flow-option" className="rounded-full border border-border px-3 py-1.5 text-left text-xs hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">{o.label}</button>
                  ))}
                </div>
              </div>
            )}
            {flow && !question && !busy && msgs.some((m) => m.local) && (
              <button type="button" onClick={restart} data-testid="chat-flow-restart" className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Ask something else
              </button>
            )}
            {busy && <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> {config.name} is typing</p>}
            {note && <p role="alert" className="rounded-md border border-border bg-background px-3 py-2 text-xs text-muted-foreground">{note}</p>}

            {leadOpen && leadState !== "sent" && (
              <form onSubmit={submitLead} className="space-y-2 rounded-xl border border-border bg-background p-3" aria-label="Send the team a message">
                <p className="text-xs font-light text-muted-foreground">Leave your details and a person will reply by email. See our <Link to="/privacy" className="underline">privacy policy</Link>.</p>
                <label className="block text-xs">Your name<input required maxLength={80} value={lead.name} onChange={(e) => setLead({ ...lead, name: e.target.value })} autoComplete="name" className={field} /></label>
                <label className="block text-xs">Email<input required type="email" maxLength={120} value={lead.email} onChange={(e) => setLead({ ...lead, email: e.target.value })} autoComplete="email" className={field} /></label>
                <label className="block text-xs">What do you need? (optional)<textarea maxLength={1000} rows={3} value={lead.message} onChange={(e) => setLead({ ...lead, message: e.target.value })} className={field} /></label>
                <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={lead.share} onChange={(e) => setLead({ ...lead, share: e.target.checked })} className="mt-0.5" /> Include this conversation so the team has context</label>
                <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Website<input tabIndex={-1} autoComplete="off" value={lead.website} onChange={(e) => setLead({ ...lead, website: e.target.value })} /></label></div>
                {leadState === "error" && <p role="alert" className="text-xs text-destructive">That did not send. Please email {SITE.emails.hello} instead.</p>}
                <Button type="submit" size="sm" disabled={leadState === "sending"}>{leadState === "sending" ? "Sending" : "Send message"}</Button>
              </form>
            )}
            {leadState === "sent" && <p role="status" className="rounded-md border border-border bg-background px-3 py-2 text-xs">Thank you. We have your message and will reply by email within one business day.</p>}
          </div>

          <form onSubmit={(e) => { e.preventDefault(); void ask(text); }} className="border-t border-border p-3">
            <div className="flex items-end gap-2">
              <label className="sr-only" htmlFor="chat-input">Your message</label>
              <textarea
                id="chat-input" ref={inputRef} value={text} rows={1} maxLength={600} placeholder="Type your question"
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void ask(text); } }}
                className={`${field} max-h-28 resize-none`}
              />
              <Button type="submit" size="icon" disabled={busy || !text.trim()} aria-label="Send your question"><Send className="h-4 w-4" aria-hidden="true" /></Button>
            </div>
            <p className="mt-2 text-[11px] font-light leading-snug text-muted-foreground">AI assistant: it can make mistakes, so check important details with our team. Conversations are not stored. Please do not share passwords or sensitive information.</p>
          </form>
        </div>
      )}
    </>
  );
}
