import { Link } from "react-router-dom";
import { Check, GitCompareArrows, Trash2, X } from "lucide-react";
import { useUI } from "@/context/UIContext";
import { getProduct } from "@/data/products";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

/** Floating compare tray + drawer (up to 3 products). */
export function CompareBar() {
  const { compare, compareOpen, setCompareOpen, removeCompare, clearCompare } = useUI();
  const items = compare.map((s) => getProduct(s)).filter((p): p is NonNullable<typeof p> => Boolean(p));

  if (items.length === 0) return null;

  const rows: { label: string; render: (p: (typeof items)[number]) => string }[] = [
    { label: "Category", render: (p) => p.category },
    { label: "Industries", render: (p) => p.industries.join(", ") },
    { label: "Deployment", render: (p) => p.deployment.join(", ") },
    { label: "Status", render: (p) => p.status },
    { label: "Key features", render: (p) => p.features.slice(0, 4).join(" · ") },
  ];

  return (
    <>
      <div
        role="region"
        aria-label="Product comparison tray"
        className="fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-xl items-center justify-between gap-3 rounded-xl border border-border bg-background/90 p-3 shadow-2xl backdrop-blur-xl"
      >
        <p className="flex items-center gap-2 pl-1 text-sm">
          <GitCompareArrows className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>
            <strong className="font-semibold">{items.length}</strong> selected
            <span className="hidden text-muted-foreground sm:inline"> (max 3)</span>
          </span>
        </p>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={clearCompare} aria-label="Clear comparison">
            <Trash2 />
          </Button>
          <Button size="sm" onClick={() => setCompareOpen(true)} disabled={items.length < 2}>
            Compare
          </Button>
        </div>
      </div>

      <Sheet open={compareOpen} onOpenChange={setCompareOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Compare products</SheetTitle>
            <SheetDescription>Side-by-side overview of your selected products.</SheetDescription>
          </SheetHeader>
          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <caption className="sr-only">Product comparison</caption>
              <thead>
                <tr>
                  <th scope="col" className="w-32 p-3 text-xs font-medium uppercase tracking-widest text-muted-foreground">
                    &nbsp;
                  </th>
                  {items.map((p) => (
                    <th key={p.slug} scope="col" className="p-3 align-top">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          to={`/products/${p.slug}`}
                          onClick={() => setCompareOpen(false)}
                          className="text-base font-semibold text-foreground hover:text-primary"
                        >
                          {p.name}
                        </Link>
                        <button
                          type="button"
                          onClick={() => removeCompare(p.slug)}
                          aria-label={`Remove ${p.name} from comparison`}
                          className="rounded p-1 text-muted-foreground hover:text-foreground"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="mt-1 text-xs font-light text-muted-foreground">{p.tagline}</p>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.label} className="border-t border-border">
                    <th scope="row" className="p-3 text-xs font-medium uppercase tracking-widest text-muted-foreground">
                      {row.label}
                    </th>
                    {items.map((p) => (
                      <td key={p.slug} className="p-3 align-top font-light text-foreground/90">
                        {row.render(p)}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr className="border-t border-border">
                  <th scope="row" className="p-3 text-xs font-medium uppercase tracking-widest text-muted-foreground">
                    Windows installer
                  </th>
                  {items.map((p) => (
                    <td key={p.slug} className="p-3">
                      {p.deployment.includes("Windows installer") ? (
                        <Check className="h-4 w-4 text-primary" aria-label="Yes" />
                      ) : (
                        <span className="text-muted-foreground" aria-label="No">
                          No
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          <div className="mt-6 flex justify-end">
            <Button asChild onClick={() => setCompareOpen(false)}>
              <Link to={`/get-quote?interest=${items.map((p) => p.slug).join(",")}`}>Request a quote for these</Link>
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
