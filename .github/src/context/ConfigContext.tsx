import { useEffect, useState, type ReactNode } from "react";
import { initConfigFromCache, refreshConfig, isDraftPreview, exitPreview } from "@/lib/site-config";

/**
 * Applies the console's settings. The first paint uses the cached copy; a fresh copy is fetched in the background
 * and the tree below is remounted only when it actually changed.
 */
initConfigFromCache();

export function ConfigRoot({ children }: { children: ReactNode }) {
  const [epoch, setEpoch] = useState(0);
  useEffect(() => {
    let alive = true;
    refreshConfig().then((changed) => {
      if (alive && changed) setEpoch((n) => n + 1);
    });
    return () => {
      alive = false;
    };
  }, []);
  return (
    <>
      {isDraftPreview() && (
        <div role="status" className="fixed inset-x-0 top-0 z-[100] flex items-center justify-center gap-3 bg-foreground px-4 py-2 text-sm text-background">
          Previewing the unpublished draft. Visitors do not see this.
          <button type="button" onClick={exitPreview} className="rounded-md border border-background/40 px-3 py-1 text-xs font-medium hover:bg-background/10">
            Exit preview
          </button>
        </div>
      )}
      <div key={epoch} style={{ display: "contents" }}>{children}</div>
    </>
  );
}

