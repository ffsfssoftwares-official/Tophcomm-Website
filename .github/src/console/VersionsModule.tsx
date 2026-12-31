import { useRef } from "react";
import { Download, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SiteConfig } from "../../shared/site-config";
import type { ActivityEntry, HistoryEntry } from "./api";
import { describeAction } from "./diff";
import { Card, Panel } from "./ui";

export function VersionsModule({ history, activity, draft, onImport, onRollback, busy }: {
  history: HistoryEntry[]; activity: ActivityEntry[]; draft: SiteConfig; onImport: (raw: unknown) => void; onRollback: (v: number) => void; busy: boolean;
}) {
  const file = useRef<HTMLInputElement | null>(null);
  const exportJson = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `tophcomm-settings-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 200_000) return window.alert("That file is too large to be a settings backup.");
    try { onImport(JSON.parse(await f.text())); } catch { window.alert("That file is not valid JSON."); }
  };

  return (
    <Panel title="Versions" lead="Every publish is kept (the latest 20). Restore an earlier one and it becomes the draft and goes live straight away.">
      <Card>
        <h2 className="text-base font-semibold text-foreground">Backup</h2>
        <p className="text-sm font-light text-muted-foreground">Download the current draft as a file, or load one into the draft. Imported values are checked like any other edit and nothing goes live until you publish. Images are not included; they stay in the media library.</p>
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="outline" size="sm" onClick={exportJson}><Download /> Download settings</Button>
          <input ref={file} type="file" accept="application/json,.json" className="sr-only" aria-label="Import settings file" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
          <Button type="button" variant="outline" size="sm" onClick={() => file.current?.click()}><Upload /> Import settings</Button>
        </div>
      </Card>

      {history.length === 0 ? (
        <p className="text-sm font-light text-muted-foreground">Nothing published yet. The site is showing its built-in content.</p>
      ) : (
        <ul className="space-y-3">
          {history.map((h, i) => (
            <li key={h.version}>
              <Card className="!space-y-0 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-foreground">
                  Version {h.version}{i === 0 && <span className="ml-2 rounded-full border border-primary/40 px-2 py-0.5 text-xs text-primary">Live</span>}
                  <span className="block text-xs font-light text-muted-foreground">{new Date(h.at).toLocaleString()} by {h.by}</span>
                </p>
                {i !== 0 && (
                  <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => { if (window.confirm(`Restore version ${h.version} and make it live?`)) onRollback(h.version); }}>
                    Restore this version
                  </Button>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}

      <section aria-labelledby="activity-h">
        <h2 id="activity-h" className="mb-3 text-base font-semibold text-foreground">Recent activity</h2>
        {activity.length === 0 ? (
          <p className="text-sm font-light text-muted-foreground">No activity recorded yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border">
            {activity.map((a, i) => (
              <li key={i} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-2.5 text-sm">
                <span className="text-foreground">{describeAction(a.action)}{a.detail && <span className="font-light text-muted-foreground"> · {a.detail}</span>}</span>
                <span className="text-xs font-light text-muted-foreground">{a.by} · {new Date(a.at).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Panel>
  );
}
