import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Palette } from "lucide-react";
import { useDesign } from "@/context/DesignContext";
import { DESIGNS } from "@/lib/design";
import { cn } from "@/lib/utils";

/** Floating design picker. Only rendered while the design lab is on (before go-live). */
export function DesignSwitcher() {
  const { design, setDesign, lab } = useDesign();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  if (!lab) return null;

  return (
    <div ref={rootRef} className="fixed bottom-24 left-4 z-30 print:hidden sm:bottom-4" data-testid="design-switcher">
      {open && (
        <div
          id={panelId}
          role="group"
          aria-label="Design concepts"
          className="absolute bottom-14 left-0 w-72 rounded-xl border border-border bg-background/95 p-2 shadow-2xl backdrop-blur-xl"
        >
          <p className="px-2 pb-1 pt-1 text-xs text-muted-foreground">Preview a design concept</p>
          <ul className="space-y-1">
            {DESIGNS.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  aria-pressed={design === d.id}
                  onClick={() => setDesign(d.id)}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-secondary",
                    design === d.id && "bg-secondary",
                  )}
                >
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center text-primary">
                    {design === d.id && <Check className="h-4 w-4" aria-hidden="true" />}
                  </span>
                  <span>
                    <span className="block text-sm font-medium text-foreground">{d.name}</span>
                    <span className="block text-xs font-light text-muted-foreground">{d.summary}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <Link
            to="/design-lab"
            onClick={() => setOpen(false)}
            className="mt-1 block rounded-lg px-2 py-2 text-sm text-primary transition-colors hover:bg-secondary"
          >
            Compare all in the design lab
          </Link>
        </div>
      )}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 items-center gap-2 rounded-full border border-border bg-background/90 px-3.5 text-sm text-foreground shadow-lg backdrop-blur-xl transition-colors hover:bg-secondary"
      >
        <Palette className="h-[18px] w-[18px] text-primary" aria-hidden="true" />
        <span className="hidden xl:inline">Design</span>
        <span className="sr-only xl:hidden">Design concepts</span>
      </button>
    </div>
  );
}
