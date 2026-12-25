import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Command } from "cmdk";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { CornerDownLeft, Search } from "lucide-react";
import { useUI } from "@/context/UIContext";
import { searchSite, type SearchKind } from "@/lib/search";
import { Dialog, DialogDescription, DialogOverlay, DialogPortal, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { track } from "@/lib/track";

const KIND_TONE: Record<SearchKind, string> = {
  Service: "text-blue-text",
  Product: "text-primary",
  Solution: "text-orange-text",
  Insight: "text-muted-foreground",
  Project: "text-muted-foreground",
  Page: "text-muted-foreground",
};

export function SearchDialog() {
  const { searchOpen, setSearchOpen } = useUI();
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const results = useMemo(() => searchSite(query), [query]);

  useEffect(() => {
    if (!searchOpen) setQuery("");
  }, [searchOpen]);
  useEffect(() => { if (searchOpen) track("search_open"); }, [searchOpen]);

  const go = (to: string) => {
    setSearchOpen(false);
    navigate(to);
  };

  return (
    <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
          aria-label="Site search"
          className="fixed left-1/2 top-[12vh] z-[61] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-background shadow-2xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
        >
          <DialogTitle className="sr-only">Search</DialogTitle>
          <DialogDescription className="sr-only">Search services, products, solutions and insights.</DialogDescription>
          <Command shouldFilter={false} label="Search the site" loop>
            <div className="flex items-center gap-3 border-b border-border px-4">
              <Search className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <Command.Input
                value={query}
                onValueChange={setQuery}
                autoFocus
                placeholder="Search services, products, insights..."
                className="h-14 w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
              />
              <kbd className="rounded border border-border px-1.5 py-0.5 text-[10px] tracking-widest text-muted-foreground">ESC</kbd>
            </div>
            <Command.List className="max-h-[55vh] overflow-y-auto p-2">
              <Command.Empty className="px-4 py-10 text-center text-sm text-muted-foreground">
                No results for &ldquo;{query}&rdquo;. Try &ldquo;ERP&rdquo;, &ldquo;security&rdquo; or &ldquo;telecom&rdquo;.
              </Command.Empty>
              {results.map((r) => (
                <Command.Item
                  key={r.id}
                  value={r.id}
                  onSelect={() => go(r.to)}
                  className="group flex cursor-pointer items-center gap-3 rounded-lg px-3 py-3 text-sm data-[selected=true]:bg-secondary"
                >
                  <span className={cn("w-16 shrink-0 text-[10px] font-medium uppercase tracking-widest", KIND_TONE[r.kind])}>
                    {r.kind}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-foreground">{r.title}</span>
                    <span className="block truncate text-xs font-light text-muted-foreground">{r.description}</span>
                  </span>
                  <CornerDownLeft className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-data-[selected=true]:opacity-100" aria-hidden="true" />
                </Command.Item>
              ))}
            </Command.List>
          </Command>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
