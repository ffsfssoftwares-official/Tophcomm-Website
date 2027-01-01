import { useSyncExternalStore } from "react";
import { getConfig, subscribeConfig } from "@/lib/site-config";
import type { SiteConfig } from "../../shared/site-config";

export function useConfig(): SiteConfig {
  return useSyncExternalStore(subscribeConfig, getConfig, getConfig);
}
