import { Link } from "react-router-dom";
import { ArrowUpRight, Check, Plus } from "lucide-react";
import type { Product } from "@/data/products";
import { Icon } from "@/components/Icon";
import { Badge } from "@/components/ui/form-controls";
import { useUI } from "@/context/UIContext";
import { cn } from "@/lib/utils";

export function ProductCard({ product, comparable = true }: { product: Product; comparable?: boolean }) {
  const { compare, toggleCompare, compareFull } = useUI();
  const selected = compare.includes(product.slug);
  const disabled = !selected && compareFull;

  return (
    <article
      className={cn(
        "glass-card group relative flex h-full flex-col p-6 transition-all duration-300 hover:-translate-y-1 hover:border-primary/40",
        product.flagship && "border-primary/30 bg-gradient-to-b from-primary/[0.07] to-transparent",
      )}
    >
      <div className="mb-5 flex items-start justify-between gap-3">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-lg border border-border bg-secondary text-primary">
          <Icon name={product.icon} className="h-6 w-6" />
        </span>
        <div className="flex flex-wrap justify-end gap-2">
          {product.flagship && <Badge tone="green">Flagship</Badge>}
          <Badge>{product.category}</Badge>
        </div>
      </div>

      <h3 className="text-lg font-semibold tracking-tight text-foreground">
        <Link to={`/products/${product.slug}`} className="after:absolute after:inset-0 after:content-['']">
          {product.name}
        </Link>
      </h3>
      <p className="mt-1 text-sm font-medium text-primary/90">{product.tagline}</p>
      <p className="mt-3 flex-1 text-sm font-light leading-relaxed text-muted-foreground">{product.summary}</p>

      <ul className="mt-5 flex flex-wrap gap-1.5" aria-label="Deployment options">
        {product.deployment.map((d) => (
          <li key={d} className="rounded border border-border px-2 py-0.5 text-[10px] uppercase tracking-widest text-muted-foreground">
            {d}
          </li>
        ))}
      </ul>

      <div className="relative z-10 mt-6 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-widest text-primary">
          Details <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        {comparable && (
          <button
            type="button"
            onClick={() => toggleCompare(product.slug)}
            disabled={disabled}
            aria-pressed={selected}
            aria-label={selected ? `Remove ${product.name} from comparison` : `Add ${product.name} to comparison`}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-widest transition-colors disabled:cursor-not-allowed disabled:opacity-40",
              selected ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:border-foreground/40 hover:text-foreground",
            )}
          >
            {selected ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            Compare
          </button>
        )}
      </div>
    </article>
  );
}
