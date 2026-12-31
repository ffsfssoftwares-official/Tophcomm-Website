import { useId, useRef, useState, type ReactNode } from "react";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import { Input, Label } from "@/components/ui/form-controls";
import { Button } from "@/components/ui/button";
import { ENV } from "@/config";
import { mediaUrl } from "../../shared/site-config";
import { useConsole } from "./ctx";

export function Panel({ title, lead, children }: { title: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-6" aria-labelledby={`h-${title.replace(/\W+/g, "-")}`}>
      <header>
        <h1 id={`h-${title.replace(/\W+/g, "-")}`} className="text-2xl font-semibold text-foreground">{title}</h1>
        {lead && <p className="mt-2 max-w-2xl text-sm font-light text-muted-foreground">{lead}</p>}
      </header>
      {children}
    </section>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`glass-card space-y-4 p-5 ${className}`}>{children}</div>;
}

export function TextField({ label, value, onChange, hint, placeholder, max, multiline = false, type = "text" }: {
  label: string; value: string; onChange: (v: string) => void; hint?: ReactNode; placeholder?: string; max?: number; multiline?: boolean; type?: string;
}) {
  const id = useId();
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      {multiline ? (
        <textarea
          id={id}
          value={value}
          maxLength={max}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={hint ? `${id}-h` : undefined}
          className="flex min-h-[110px] w-full rounded-md border border-input bg-muted/60 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        />
      ) : (
        <Input id={id} type={type} value={value} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} aria-describedby={hint ? `${id}-h` : undefined} />
      )}
      {hint && <p id={`${id}-h`} className="mt-1.5 text-xs font-light text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-3 text-sm text-foreground">
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]" />
      <span>
        {label}
        {hint && <span className="block text-xs font-light text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

export function SelectField<T extends string>({ label, value, onChange, options, hint }: {
  label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; hint?: string;
}) {
  const id = useId();
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="flex h-11 w-full rounded-md border border-input bg-muted/60 px-3 text-sm text-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      >
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {hint && <p className="mt-1.5 text-xs font-light text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Pick an image from the media library, or upload a new one. */
export function MediaField({ label, value, onChange }: { label: string; value: string; onChange: (id: string) => void }) {
  const { media, upload } = useConsole();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement | null>(null);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    const id = await upload(f);
    setBusy(false);
    if (id) {
      onChange(id);
      setOpen(false);
    }
  };

  return (
    <div>
      <Label>{label}</Label>
      <div className="flex items-center gap-3">
        <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/40">
          {value ? <img src={mediaUrl(ENV.formsEndpoint, value)} alt="" className="h-full w-full object-contain" /> : <ImagePlus className="h-5 w-5 text-muted-foreground" aria-hidden="true" />}
        </span>
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {value ? "Change image" : "Choose image"}
        </Button>
        {value && (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange("")}>
            Remove
          </Button>
        )}
      </div>
      {open && (
        <div className="mt-3 rounded-md border border-border p-3">
          <div className="flex flex-wrap items-center gap-3">
            <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label={`Upload an image for ${label}`} onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
            <Button type="button" size="sm" onClick={() => file.current?.click()} disabled={busy}>
              <Upload /> {busy ? "Uploading" : "Upload new"}
            </Button>
            <span className="text-xs font-light text-muted-foreground">PNG, JPEG or WebP, up to 1.5 MB.</span>
          </div>
          {media.length === 0 ? (
            <p className="mt-3 text-sm font-light text-muted-foreground">No images yet. Upload one to get started.</p>
          ) : (
            <ul className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
              {media.map((m) => (
                <li key={m.id}>
                  <button type="button" onClick={() => { onChange(m.id); setOpen(false); }} aria-label={`Use ${m.name || "image"}`} className={`flex aspect-square w-full items-center justify-center overflow-hidden rounded-md border bg-muted/40 ${m.id === value ? "border-primary" : "border-border hover:border-primary/60"}`}>
                    <img src={mediaUrl(ENV.formsEndpoint, m.id)} alt="" loading="lazy" className="h-full w-full object-contain" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function RemoveButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <Button type="button" variant="ghost" size="sm" onClick={onClick} aria-label={label}>
      <Trash2 /> Remove
    </Button>
  );
}
