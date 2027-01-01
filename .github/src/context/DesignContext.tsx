import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DESIGN_KEY, buildDefaultDesign, currentDesign, labEnabled, themeColorFor, type DesignId } from "@/lib/design";

interface DesignState {
  design: DesignId;
  defaultDesign: DesignId;
  /** True while the design lab is on (before go-live, or when VITE_DESIGN_LAB=true). */
  lab: boolean;
  setDesign: (d: DesignId) => void;
  reset: () => void;
}

const DesignContext = createContext<DesignState | null>(null);

export function DesignProvider({ children }: { children: ReactNode }) {
  const [design, setDesignState] = useState<DesignId>(currentDesign);
  const lab = labEnabled();
  const defaultDesign = buildDefaultDesign();

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-design", design);
    const theme = root.getAttribute("data-theme") === "light" ? "light" : "dark";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", themeColorFor(design, theme));
  }, [design]);

  const setDesign = useCallback(
    (d: DesignId) => {
      if (!lab) return; // once live, the design is fixed at build time
      setDesignState(d);
      try {
        localStorage.setItem(DESIGN_KEY, d);
      } catch {
        /* storage can be blocked; the choice then lasts for this visit only */
      }
    },
    [lab],
  );

  const reset = useCallback(() => {
    setDesignState(defaultDesign);
    try {
      localStorage.removeItem(DESIGN_KEY);
    } catch {
      /* ignore */
    }
  }, [defaultDesign]);

  const value = useMemo(() => ({ design, defaultDesign, lab, setDesign, reset }), [design, defaultDesign, lab, setDesign, reset]);
  return <DesignContext.Provider value={value}>{children}</DesignContext.Provider>;
}

export function useDesign(): DesignState {
  const ctx = useContext(DesignContext);
  if (!ctx) throw new Error("useDesign must be used inside DesignProvider");
  return ctx;
}
