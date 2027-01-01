import type { DesignId } from "@/lib/design";

/** A small, inert sample of the site in one design and theme. Scoped with its own data-design and data-theme. */
export function DesignSample({ id, theme }: { id: DesignId; theme: "dark" | "light" }) {
  return (
    <div
      aria-hidden="true"
      data-design={id}
      data-theme={theme}
      className="rounded-lg border border-border bg-background p-5 text-foreground"
    >
      <p className="text-xs text-muted-foreground">{theme === "dark" ? "Dark theme" : "Light theme"}</p>
      <h3 className="mt-2 text-xl font-semibold leading-tight">Networks that stay up</h3>
      <p className="mt-2 text-sm font-light text-muted-foreground">Planning, build and support for telecom operators and enterprises.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <span className="inline-flex h-9 items-center rounded-md bg-foreground px-4 text-sm font-medium text-background">Get a quote</span>
        <span className="inline-flex h-9 items-center rounded-md border border-border px-4 text-sm text-foreground">Our services</span>
      </div>
      <div className="glass-card mt-4 rounded-lg p-3">
        <p className="text-sm font-medium text-primary">Site survey</p>
        <p className="text-xs font-light text-muted-foreground">Scheduled for review</p>
      </div>
    </div>
  );
}
