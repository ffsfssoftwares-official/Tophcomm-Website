import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/layout/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { sanitizeConfig, type Issue, type SiteConfig } from "../../shared/site-config";
import { deleteImage, loadState, loginUrl, publish, rollback, saveDraft, uploadImage, type ConsoleState, type LoadResult, type MediaItem } from "./api";
import { Ctx } from "./ctx";
import { changedSections } from "./diff";
import { DesignModule } from "./DesignModule";
import { ContentModule } from "./ContentModule";
import { PartnersModule } from "./PartnersModule";
import { SiteModule } from "./SiteModule";
import { IntegrationsModule } from "./IntegrationsModule";
import { MediaModule } from "./MediaModule";
import { RatingsStrip, ReviewsModule } from "./ReviewsModule";
import { InsightsModule } from "./InsightsModule";
import { AiModule } from "./AiModule";
import { VersionsModule } from "./VersionsModule";
import { BookingsModule } from "./BookingsModule";
import { FollowUpsModule } from "./FollowUpsModule";
import { GrowthModule } from "./GrowthModule";
import { Card, Panel } from "./ui";

type ModuleId = "overview" | "design" | "content" | "partners" | "site" | "integrations" | "media" | "reviews" | "bookings" | "followups" | "growth" | "insights" | "ai" | "versions";
const BACKUP_KEY = "tophcomm-console-unsaved";
const MODULES: { id: ModuleId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "design", label: "Design studio" },
  { id: "content", label: "Content" },
  { id: "partners", label: "Partners" },
  { id: "site", label: "Site and contact" },
  { id: "integrations", label: "Integrations" },
  { id: "media", label: "Media library" },
  { id: "reviews", label: "Reviews" },
  { id: "bookings", label: "Bookings" },
  { id: "followups", label: "Follow-ups" },
  { id: "growth", label: "Growth" },
  { id: "insights", label: "Insights" },
  { id: "ai", label: "AI employee" },
  { id: "versions", label: "Versions" },
];

function Gate({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="container-x section-pad">
      <div className="mx-auto max-w-xl space-y-5">
        <h1 className="h-display text-3xl">{title}</h1>
        {children}
      </div>
    </main>
  );
}

export default function Console() {
  const [load, setLoad] = useState<LoadResult | null>(null);
  useEffect(() => {
    let alive = true;
    loadState().then((r) => alive && setLoad(r));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <>
      <Helmet>
        <title>Console | Tophcomm Systems</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      {!load && <Gate title="Console"><p role="status" className="text-sm text-muted-foreground">Checking your sign-in…</p></Gate>}
      {load?.kind === "signed-out" && (
        <Gate title="Sign in to the console">
          <p className="text-sm font-light text-muted-foreground">The console is limited to approved administrators. You sign in with Cloudflare Access, then return here.</p>
          <Button asChild><a href={loginUrl()}>Sign in</a></Button>
          <p className="text-xs font-light text-muted-foreground">Signed in but still seeing this page? Your email may not be on the administrator list.</p>
        </Gate>
      )}
      {load?.kind === "not-configured" && (
        <Gate title="Console not set up yet">
          <p className="text-sm font-light text-muted-foreground">The form service is running, but Cloudflare Access is not connected to it. Set <code>ACCESS_TEAM_DOMAIN</code>, <code>ACCESS_AUD</code> and <code>ADMIN_EMAILS</code> on the Worker. Steps are in docs/CONSOLE.md.</p>
          <Button asChild variant="outline"><Link to="/">Back to the site</Link></Button>
        </Gate>
      )}
      {load?.kind === "error" && (
        <Gate title="Console unavailable">
          <p role="alert" className="text-sm text-destructive">{load.message}</p>
          <Button onClick={() => location.reload()}>Try again</Button>
        </Gate>
      )}
      {load?.kind === "ok" && <Workspace initial={load.state} />}
    </>
  );
}

function Workspace({ initial }: { initial: ConsoleState }) {
  const [draft, setDraft] = useState<SiteConfig>(initial.draft);
  const [savedJson, setSavedJson] = useState(JSON.stringify(initial.draft));
  const [published, setPublished] = useState(initial.published);
  const [history, setHistory] = useState(initial.history);
  const [media, setMedia] = useState<MediaItem[]>(initial.media);
  const [activity, setActivity] = useState(initial.activity);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [module, setModule] = useState<ModuleId>("overview");
  const [busy, setBusy] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const [note, setNote] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const [recover, setRecover] = useState<SiteConfig | null>(() => {
    try {
      const raw = sessionStorage.getItem(BACKUP_KEY);
      if (!raw) return null;
      const c = sanitizeConfig(JSON.parse(raw)).config;
      return JSON.stringify(c) !== JSON.stringify(initial.draft) ? c : null;
    } catch { return null; }
  });

  const dirty = useMemo(() => JSON.stringify(draft) !== savedJson, [draft, savedJson]);
  const unpublished = useMemo(() => JSON.stringify({ ...draft, version: 0, updatedAt: "" }) !== JSON.stringify({ ...published, version: 0, updatedAt: "" }), [draft, published]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Keep unsaved edits for this browser tab, so a reload or an expired sign-in does not lose them.
  useEffect(() => {
    if (recover) return;
    try {
      if (dirty) sessionStorage.setItem(BACKUP_KEY, JSON.stringify(draft));
      else sessionStorage.removeItem(BACKUP_KEY);
    } catch { /* storage can be blocked */ }
  }, [draft, dirty, recover]);

  const notify = useCallback((text: string, tone: "ok" | "error" = "ok") => setNote({ text, tone }), []);
  const patch = useCallback((fn: (d: SiteConfig) => void) => setDraft((cur) => { const n = structuredClone(cur); fn(n); return n; }), []);

  const refresh = useCallback(async () => {
    const r = await loadState();
    if (r.kind !== "ok") return notify("Could not refresh. Sign in again.", "error");
    setPublished(r.state.published); setHistory(r.state.history); setMedia(r.state.media); setActivity(r.state.activity);
    return r.state;
  }, [notify]);

  const upload = useCallback(async (file: File) => {
    const r = await uploadImage(file);
    if (!r.ok) { notify(r.message, "error"); return null; }
    setMedia((m) => [{ id: r.id, type: file.type, size: file.size, name: file.name, at: new Date().toISOString() }, ...m]);
    notify(`Uploaded ${file.name}.`);
    return r.id;
  }, [notify]);

  const removeMedia = useCallback(async (id: string) => {
    if (await deleteImage(id)) { setMedia((m) => m.filter((x) => x.id !== id)); notify("Image deleted."); }
    else notify("Could not delete that image.", "error");
  }, [notify]);

  const save = async (): Promise<boolean> => {
    setBusy(true);
    const r = await saveDraft(draft);
    setBusy(false);
    if (!r.ok) { notify(r.message, "error"); setSignedOut(/signed out/i.test(r.message)); return false; }
    setSignedOut(false);
    setDraft(r.draft); setSavedJson(JSON.stringify(r.draft)); setIssues(r.issues);
    notify(r.issues.length ? `Draft saved. ${r.issues.length} value${r.issues.length === 1 ? " was" : "s were"} not accepted, see Overview.` : "Draft saved.", r.issues.length ? "error" : "ok");
    return true;
  };

  const doPublish = async () => {
    const parts = changedSections(draft, published);
    const list = parts.length ? `\n\nChanges:\n- ${parts.join("\n- ")}` : "";
    if (!window.confirm(`Publish the draft? Visitors see it within a minute.${list}`)) return;
    if (dirty && !(await save())) return;
    setBusy(true);
    const r = await publish();
    if (r.ok) { await refresh(); notify(`Published as version ${r.version}.`); } else notify(r.message, "error");
    setBusy(false);
  };

  const doRollback = async (v: number) => {
    setBusy(true);
    const r = await rollback(v);
    if (r.ok) {
      const s = await refresh();
      if (s) { setDraft(s.draft); setSavedJson(JSON.stringify(s.draft)); }
      notify(`Restored. Live as version ${r.version}.`);
    } else notify(r.message, "error");
    setBusy(false);
  };

  const preview = async () => {
    if (dirty && !(await save())) return;
    window.open("/?preview=draft", "_blank", "noopener");
  };

  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void saveRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const importConfig = (raw: unknown) => {
    const { config, issues: found } = sanitizeConfig(raw);
    setDraft({ ...config, version: draft.version, updatedAt: draft.updatedAt });
    setIssues(found);
    notify(found.length ? `Imported. ${found.length} value(s) were not accepted.` : "Imported into the draft. Review, then save.", found.length ? "error" : "ok");
  };

  const ctx = useMemo(() => ({ draft, patch, media, upload, removeMedia, notify }), [draft, patch, media, upload, removeMedia, notify]);
  const go = (m: ModuleId) => { setModule(m); window.setTimeout(() => mainRef.current?.focus({ preventScroll: true }), 0); };

  return (
    <Ctx.Provider value={ctx}>
      <div className="min-h-screen bg-background text-foreground">
        <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur">
          <div className="flex flex-wrap items-center gap-3 px-4 py-3 md:px-6">
            <Link to="/" aria-label="Back to the site"><Logo /></Link>
            <span className="text-sm font-medium">Console</span>
            <span className="hidden text-xs font-light text-muted-foreground md:inline">Signed in as {initial.me}</span>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <span role="status" className={`text-xs ${note?.tone === "error" ? "text-destructive" : "text-muted-foreground"}`}>
                {note?.text ?? (dirty ? "Unsaved changes" : unpublished ? "Draft not published" : "Everything is published")}
              </span>
              {signedOut && <a href={loginUrl()} target="_blank" rel="noopener noreferrer" className="text-xs underline underline-offset-4">Sign in again (new tab)</a>}
              <ThemeToggle />
              <Button type="button" variant="outline" size="sm" onClick={preview} disabled={busy}>Preview draft</Button>
              <Button type="button" variant="outline" size="sm" onClick={save} disabled={busy || !dirty}>Save draft</Button>
              <Button type="button" size="sm" onClick={doPublish} disabled={busy || (!dirty && !unpublished)}>Publish</Button>
            </div>
          </div>
          <nav aria-label="Console sections" className="flex gap-1 overflow-x-auto px-4 pb-2 md:px-6">
            {MODULES.map((m) => (
              <button key={m.id} type="button" aria-current={module === m.id ? "page" : undefined} onClick={() => go(m.id)} className={`whitespace-nowrap rounded-md px-3 py-2 text-sm ${module === m.id ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                {m.label}
              </button>
            ))}
          </nav>
        </header>
        <main ref={mainRef} tabIndex={-1} className="mx-auto max-w-5xl px-4 py-8 outline-none md:px-6">
          {recover && (
            <div role="alert" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-secondary px-4 py-3 text-sm">
              <span>You have unsaved edits from earlier in this tab. Restore them?</span>
              <span className="flex gap-2">
                <Button type="button" size="sm" onClick={() => { setDraft({ ...recover, version: draft.version, updatedAt: draft.updatedAt }); setRecover(null); }}>Restore edits</Button>
                <Button type="button" size="sm" variant="outline" onClick={() => { try { sessionStorage.removeItem(BACKUP_KEY); } catch { /* ignore */ } setRecover(null); }}>Discard</Button>
              </span>
            </div>
          )}
          {module === "overview" && <Overview issues={issues} published={published} draft={draft} unpublished={unpublished} go={go} />}
          {module === "design" && <DesignModule />}
          {module === "content" && <ContentModule />}
          {module === "partners" && <PartnersModule />}
          {module === "site" && <SiteModule />}
          {module === "integrations" && <IntegrationsModule />}
          {module === "media" && <MediaModule />}
          {module === "reviews" && <ReviewsModule />}
          {module === "bookings" && <BookingsModule />}
          {module === "followups" && <FollowUpsModule />}
          {module === "growth" && <GrowthModule />}
          {module === "insights" && <InsightsModule />}
          {module === "ai" && <AiModule />}
          {module === "versions" && <VersionsModule history={history} activity={activity} draft={draft} onImport={importConfig} onRollback={doRollback} busy={busy} />}
        </main>
      </div>
    </Ctx.Provider>
  );
}

function Overview({ issues, published, draft, unpublished, go }: { issues: Issue[]; published: SiteConfig; draft: SiteConfig; unpublished: boolean; go: (m: ModuleId) => void }) {
  const changes = changedSections(draft, published);
  const tiles: { id: ModuleId; title: string; text: string }[] = [
    { id: "design", title: "Design studio", text: "Concept, theme, corners, glow and the home 3D scene." },
    { id: "content", title: "Content", text: "Show, hide and reword services, products, solutions, insights and the team." },
    { id: "partners", title: "Partners", text: "Names and logos. Shows “To be announced” until you switch it on." },
    { id: "site", title: "Site and contact", text: "Legal name, emails, phone, address and social links." },
    { id: "integrations", title: "Integrations", text: "Turnstile, booking and analytics identifiers." },
    { id: "media", title: "Media library", text: "Upload and manage logos and photos." },
    { id: "reviews", title: "Reviews", text: "Invite clients, approve what they write, and switch the page and rating tab." },
    { id: "bookings", title: "Bookings", text: "Call hours, length and rules, and everyone who booked. Visitors pick a time on the website." },
    { id: "followups", title: "Follow-ups", text: "Instant reply, booking confirmation and an optional email series. Edit the wording, test it, switch it on." },
    { id: "growth", title: "Growth", text: "Tracked links for every platform, search targets, and a ping to search engines about new pages." },
    { id: "insights", title: "Insights", text: "Visitors, sources, places, devices and what people do. Cookie-free." },
    { id: "ai", title: "AI employee", text: "Toph answers visitors, collects enquiries and hands over to you. One switch." },
  ];
  return (
    <Panel title="Overview" lead={published.version ? `Live: version ${published.version}, published ${new Date(published.updatedAt).toLocaleString()}.` : "Nothing published from the console yet. The site shows its built-in content."}>
      {unpublished && <p role="status" className="rounded-md border border-border bg-secondary px-4 py-3 text-sm text-foreground">You have draft changes that visitors cannot see yet{changes.length ? `: ${changes.join(", ")}` : ""}. Use Preview draft to check them, then Publish. Ctrl+S saves the draft.</p>}
      {issues.length > 0 && (
        <Card>
          <h2 className="text-base font-semibold text-foreground">Values that were not accepted</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {issues.map((i, n) => <li key={n}><code>{i.path}</code>: {i.message}</li>)}
          </ul>
        </Card>
      )}
      <RatingsStrip onOpen={() => go("reviews")} />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((t) => (
          <li key={t.id}>
            <button type="button" onClick={() => go(t.id)} className="glass-card block h-full w-full p-5 text-left">
              <span className="block text-base font-semibold text-foreground">{t.title}</span>
              <span className="mt-1 block text-sm font-light text-muted-foreground">{t.text}</span>
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
