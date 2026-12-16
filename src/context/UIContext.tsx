import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export const COMPARE_LIMIT = 3;

interface UIState {
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  bookingOpen: boolean;
  setBookingOpen: (open: boolean) => void;
  compare: string[];
  compareOpen: boolean;
  setCompareOpen: (open: boolean) => void;
  toggleCompare: (slug: string) => void;
  removeCompare: (slug: string) => void;
  clearCompare: () => void;
  compareFull: boolean;
}

const UIContext = createContext<UIState | null>(null);

export function UIProvider({ children }: { children: ReactNode }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [compare, setCompare] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const toggleCompare = useCallback((slug: string) => {
    setCompare((prev) => {
      if (prev.includes(slug)) return prev.filter((s) => s !== slug);
      if (prev.length >= COMPARE_LIMIT) return prev;
      return [...prev, slug];
    });
  }, []);

  const removeCompare = useCallback((slug: string) => setCompare((prev) => prev.filter((s) => s !== slug)), []);
  const clearCompare = useCallback(() => {
    setCompare([]);
    setCompareOpen(false);
  }, []);

  // Cmd/Ctrl + K opens global search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const value = useMemo<UIState>(
    () => ({
      searchOpen,
      setSearchOpen,
      bookingOpen,
      setBookingOpen,
      compare,
      compareOpen,
      setCompareOpen,
      toggleCompare,
      removeCompare,
      clearCompare,
      compareFull: compare.length >= COMPARE_LIMIT,
    }),
    [searchOpen, bookingOpen, compare, compareOpen, toggleCompare, removeCompare, clearCompare],
  );

  return <UIContext.Provider value={value}>{children}</UIContext.Provider>;
}

export function useUI() {
  const ctx = useContext(UIContext);
  if (!ctx) throw new Error("useUI must be used within UIProvider");
  return ctx;
}
