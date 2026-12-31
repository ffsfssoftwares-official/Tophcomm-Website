import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useConsole } from "./ctx";
import { Card, Panel, TextField, Toggle } from "./ui";
import {
  createInvites, decide, loadReviewsAdmin, revokeInvite, saveSettings,
  type AdminReview, type ReviewsAdminState,
} from "./reviewsApi";

const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);
const linkFor = (token: string) => `${window.location.origin}/review?t=${token}`;
const message = (label: string, link: string) =>
  `Hello ${label},\n\nThank you for working with Tophcomm Systems. If you have two minutes, we would value an honest review of the experience:\n${link}\n\nThe link works once and expires in 60 days. Whatever you write is shown exactly as you wrote it, after a short approval on our side.\n\nFritz F. Suarez\nTophcomm Systems | FS Softwares`;

async function copy(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/** Live state for the reviews tab and the Overview strip. These settings save immediately; they are not part of the draft and publish flow. */
function useReviewsState() {
  const [state, setState] = useState<ReviewsAdminState | null>(null);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    const r = await loadReviewsAdmin();
    if (r.ok) { setState(r.state); setError(""); } else setError(r.message);
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  return { state, setState, error, reload };
}

type Hook = ReturnType<typeof useReviewsState>;

/** Compact ratings summary with the two switches. Used on the Overview and at the top of the Reviews tab. */
export function RatingsStripView({ hook, onOpen }: { hook: Hook; onOpen?: () => void }) {
  const { notify } = useConsole();
  const { state, setState, error } = hook;
  if (error) return <Card><p role="status" className="text-sm text-muted-foreground">Ratings: {error}</p></Card>;
  if (!state) return <Card><p role="status" className="text-sm text-muted-foreground">Loading ratings…</p></Card>;
  const set = async (patch: Partial<typeof state.settings>) => {
    const next = { ...state.settings, ...patch };
    setState({ ...state, settings: next }); // show the switch moving at once; undo if the save fails
    const saved = await saveSettings(next);
    if (saved) { setState({ ...state, settings: saved }); notify("Reviews setting saved and live.", "ok"); } else { setState(state); notify("Could not save the reviews setting.", "error"); }
  };
  const { stats, settings } = state;
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-foreground">Client ratings</h2>
          <p className="text-sm font-light text-muted-foreground" data-testid="ratings-summary">
            {stats.count ? `${stats.average.toFixed(1)} out of 5 from ${stats.count} approved ${stats.count === 1 ? "review" : "reviews"}` : "No approved reviews yet"}
            {stats.pending > 0 && ` · ${stats.pending} waiting for approval`}
          </p>
        </div>
        {onOpen && <Button type="button" variant="outline" size="sm" onClick={onOpen}>Open reviews</Button>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Toggle label="Show the reviews page" checked={settings.pageEnabled} onChange={(v) => void set({ pageEnabled: v })} hint="Off hides the page's reviews and the rating tab. Takes effect within a minute." />
        <Toggle label="Show the small ratings tab" checked={settings.tabEnabled} onChange={(v) => void set({ tabEnabled: v })} hint="The edge tab with the average. It also needs the page switch on and one approved review." />
      </div>
    </Card>
  );
}

/** Overview version: loads its own copy of the state. */
export function RatingsStrip({ onOpen }: { onOpen?: () => void }) {
  return <RatingsStripView hook={useReviewsState()} onOpen={onOpen} />;
}

export function ReviewsModule() {
  const { notify } = useConsole();
  const hook = useReviewsState();
  const { state, setState, error, reload } = hook;
  const [kind, setKind] = useState<"company" | "individual">("company");
  const [names, setNames] = useState("");
  const [fresh, setFresh] = useState<{ token: string; label: string }[]>([]);
  const [busy, setBusy] = useState(false);

  if (error) return <Panel title="Reviews" lead="Invite clients, approve what they write, and switch the page and rating tab."><p role="alert" className="text-sm text-destructive">{error}</p></Panel>;
  if (!state) return <Panel title="Reviews"><p role="status" className="text-sm text-muted-foreground">Loading…</p></Panel>;

  const labels = names.split("\n").map((s) => s.trim()).filter(Boolean);
  const make = async () => {
    setBusy(true);
    const r = await createInvites(kind, labels);
    setBusy(false);
    if (!r.ok) { notify(r.error === "too_many_invites" ? "Too many open invites. Revoke some first." : "Could not create the links.", "error"); return; }
    setFresh(r.invites.map((i) => ({ token: i.token, label: i.label })));
    setNames("");
    notify(`Created ${r.invites.length} review ${r.invites.length === 1 ? "link" : "links"}.`, "ok");
    void reload();
  };
  const act = async (id: string, action: "approve" | "reject" | "unapprove" | "delete", source?: { sourceUrl: string; sourceLabel: string }) => {
    setBusy(true);
    const ok = await decide(id, action, source);
    setBusy(false);
    notify(ok ? (action === "approve" ? "Approved. It is live within a minute." : "Done.") : "That did not save.", ok ? "ok" : "error");
    void reload();
  };
  const order = { pending: 0, approved: 1, rejected: 2 } as const;
  const items = [...state.items].sort((a, b) => order[a.status] - order[b.status] || b.createdAt.localeCompare(a.createdAt));
  const openInvites = state.invites.filter((i) => !i.used);

  return (
    <Panel title="Reviews" lead="Clients write their own reviews through a personal link. Nothing is shown until you approve it, and review wording cannot be edited here.">
      <RatingsStripView hook={hook} />

      <Card>
        <h2 className="text-base font-semibold text-foreground">Ask for reviews</h2>
        <p className="text-sm font-light text-muted-foreground">One name per line, up to 20 at a time. Each person gets a single-use link that lasts 60 days.</p>
        <fieldset className="flex gap-4">
          <legend className="sr-only">Who is being invited</legend>
          {([["company", "Companies"], ["individual", "Individuals"]] as const).map(([v, l]) => (
            <label key={v} className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
              <input type="radio" name="rv-kind" checked={kind === v} onChange={() => setKind(v)} className="h-4 w-4 accent-[hsl(var(--primary))]" />{l}
            </label>
          ))}
        </fieldset>
        <TextField label="Names" multiline value={names} onChange={setNames} placeholder={kind === "company" ? "One company per line" : "One person per line"} />
        <Button type="button" onClick={() => void make()} disabled={busy || labels.length === 0}>Create {labels.length || ""} {labels.length === 1 ? "link" : "links"}</Button>
        {fresh.length > 0 && (
          <ul className="space-y-3" aria-label="New review links">
            {fresh.map((f) => (
              <li key={f.token} className="rounded-md border border-border p-3 text-sm">
                <p className="font-medium text-foreground">{f.label}</p>
                <p className="break-all font-mono text-xs text-muted-foreground">{linkFor(f.token)}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={async () => notify((await copy(linkFor(f.token))) ? "Link copied." : "Copy failed. Select the link and copy it.", "ok")}>Copy link</Button>
                  <Button type="button" size="sm" variant="outline" onClick={async () => notify((await copy(message(f.label, linkFor(f.token)))) ? "Message copied." : "Copy failed.", "ok")}>Copy message</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs font-light text-muted-foreground">Links are shown once here. Later, only the open invites below stay listed.</p>
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-foreground">Open invites ({openInvites.length})</h2>
        {openInvites.length === 0 ? <p className="text-sm font-light text-muted-foreground">No open invites.</p> : (
          <ul className="divide-y divide-border">
            {openInvites.map((i) => (
              <li key={i.token} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="text-foreground">{i.label} <span className="text-xs text-muted-foreground">({i.kind}, expires {i.expiresAt.slice(0, 10)})</span></span>
                <span className="flex gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={async () => notify((await copy(message(i.label, linkFor(i.token)))) ? "Message copied." : "Copy failed.", "ok")}>Copy message</Button>
                  <Button type="button" size="sm" variant="outline" aria-label={`Revoke the link for ${i.label}`} onClick={async () => { await revokeInvite(i.token); notify("Link revoked.", "ok"); void reload(); }}>Revoke</Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <section aria-labelledby="rv-queue" className="space-y-3">
        <h2 id="rv-queue" className="text-base font-semibold text-foreground">Reviews ({items.length})</h2>
        {items.length === 0 && <p className="text-sm font-light text-muted-foreground">Nothing yet. Reviews appear here when a client submits one.</p>}
        <ul className="space-y-3">
          {items.map((r) => <ReviewRow key={r.id} r={r} busy={busy} act={act} />)}
        </ul>
      </section>

      <Links state={state} onSaved={(s) => setState({ ...state, settings: s })} />
    </Panel>
  );
}

function ReviewRow({ r, busy, act }: { r: AdminReview; busy: boolean; act: (id: string, a: "approve" | "reject" | "unapprove" | "delete", s?: { sourceUrl: string; sourceLabel: string }) => Promise<void> }) {
  const [label, setLabel] = useState(r.sourceLabel);
  const [url, setUrl] = useState(r.sourceUrl);
  const tone = r.status === "approved" ? "text-primary" : r.status === "rejected" ? "text-destructive" : "text-muted-foreground";
  return (
    <li>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-medium text-foreground">{r.name} <span className="font-light text-muted-foreground">{[r.role, r.company].filter(Boolean).join(", ")}</span></span>
          <span className={tone}><span aria-label={`${r.rating} out of 5`}>{stars(r.rating)}</span> · {r.status}</span>
        </div>
        <p className="whitespace-pre-wrap text-sm font-light text-foreground">{r.text}</p>
        <p className="text-xs text-muted-foreground">Invited as {r.label} · {r.createdAt.slice(0, 10)}</p>
        {r.status !== "approved" && (
          <div className="grid gap-3 md:grid-cols-2">
            <TextField label="Also posted on (optional)" value={label} max={40} placeholder="LinkedIn, Facebook, a job board" onChange={setLabel} />
            <TextField label="Link to that post (optional)" value={url} placeholder="https://" onChange={(v) => setUrl(v.trim())} hint="Full https:// address." />
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {r.status !== "approved" && <Button type="button" size="sm" disabled={busy} aria-label={`Approve the review from ${r.name}`} onClick={() => void act(r.id, "approve", { sourceUrl: url, sourceLabel: label })}>Approve</Button>}
          {r.status === "pending" && <Button type="button" size="sm" variant="outline" disabled={busy} aria-label={`Reject the review from ${r.name}`} onClick={() => void act(r.id, "reject")}>Reject</Button>}
          {r.status === "approved" && <Button type="button" size="sm" variant="outline" disabled={busy} aria-label={`Take down the review from ${r.name}`} onClick={() => void act(r.id, "unapprove")}>Take down</Button>}
          <Button type="button" size="sm" variant="outline" disabled={busy} aria-label={`Delete the review from ${r.name}`} onClick={() => { if (window.confirm("Delete this review for good?")) void act(r.id, "delete"); }}>Delete</Button>
        </div>
      </Card>
    </li>
  );
}

function Links({ state, onSaved }: { state: ReviewsAdminState; onSaved: (s: ReviewsAdminState["settings"]) => void }) {
  const { notify } = useConsole();
  const [links, setLinks] = useState(state.settings.links);
  const save = async () => {
    const saved = await saveSettings({ ...state.settings, links: links.filter((l) => l.label.trim() && l.url.trim()) });
    if (saved) { onSaved(saved); setLinks(saved.links); notify("Links saved and live.", "ok"); } else notify("Could not save. Each link needs a label and a full https:// address.", "error");
  };
  return (
    <Card>
      <h2 className="text-base font-semibold text-foreground">Where else we are reviewed</h2>
      <p className="text-sm font-light text-muted-foreground">Buttons on the reviews page that open LinkedIn, Facebook, Google or a job board. Up to 10.</p>
      <ul className="space-y-3">
        {links.map((l, i) => (
          <li key={i} className="grid gap-3 md:grid-cols-[1fr_2fr_auto] md:items-end">
            <TextField label="Label" value={l.label} max={40} onChange={(v) => setLinks(links.map((x, n) => (n === i ? { ...x, label: v } : x)))} />
            <TextField label="Address" value={l.url} placeholder="https://" onChange={(v) => setLinks(links.map((x, n) => (n === i ? { ...x, url: v.trim() } : x)))} />
            <Button type="button" size="sm" variant="outline" aria-label={`Remove ${l.label || "link"}`} onClick={() => setLinks(links.filter((_, n) => n !== i))}>Remove</Button>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        {links.length < 10 && <Button type="button" variant="outline" onClick={() => setLinks([...links, { label: "", url: "" }])}>Add a link</Button>}
        <Button type="button" onClick={() => void save()}>Save links</Button>
      </div>
    </Card>
  );
}
