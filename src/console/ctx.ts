import { createContext, useContext } from "react";
import type { SiteConfig } from "../../shared/site-config";
import type { MediaItem } from "./api";

export interface ConsoleCtx {
  draft: SiteConfig;
  patch: (fn: (d: SiteConfig) => void) => void;
  media: MediaItem[];
  upload: (file: File) => Promise<string | null>;
  removeMedia: (id: string) => Promise<void>;
  notify: (message: string, tone?: "ok" | "error") => void;
}
export const Ctx = createContext<ConsoleCtx | null>(null);
export function useConsole(): ConsoleCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useConsole outside Console");
  return v;
}
