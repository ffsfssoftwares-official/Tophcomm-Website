import { Button } from "@/components/ui/button";
import type { HistoryEntry } from "./api";
import { Card, Panel } from "./ui";

export function VersionsModule({ history, onRollback, busy }: { history: HistoryEntry[]; onRollback: (v: number) => void; busy: boolean }) {
  return (
    <Panel title="Versions" lead="Every publish is kept (the latest 20). Restore an earlier one and it becomes the draft and goes live straight away.">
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
    </Panel>
  );
}
