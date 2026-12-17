import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ENV } from "@/config";
import { mediaUrl } from "../../shared/site-config";
import { useConsole } from "./ctx";
import { Card, Panel, RemoveButton } from "./ui";

export function MediaModule() {
  const { media, upload, removeMedia, draft } = useConsole();
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement | null>(null);
  const used = new Set<string>([
    ...draft.partners.items.map((p) => p.logo),
    ...Object.values(draft.content.photos),
    ...draft.content.extraTeam.map((t) => t.photo),
  ]);
  return (
    <Panel title="Media library" lead="Logos and photos for partners and the team. PNG, JPEG or WebP, up to 1.5 MB each, 60 images in all. SVG is not accepted because it can carry scripts.">
      <input ref={input} type="file" multiple accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Upload images" onChange={async (e) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = "";
        setBusy(true);
        for (const f of files) await upload(f);
        setBusy(false);
      }} />
      <Button type="button" onClick={() => input.current?.click()} disabled={busy}><Upload /> {busy ? "Uploading" : "Upload images"}</Button>
      {media.length === 0 ? (
        <p className="text-sm font-light text-muted-foreground">No images yet. Upload a logo or a photo to get started.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {media.map((m) => (
            <li key={m.id}>
              <Card className="!space-y-3 !p-3">
                <span className="flex h-28 items-center justify-center overflow-hidden rounded-md bg-muted/40">
                  <img src={mediaUrl(ENV.formsEndpoint, m.id)} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />
                </span>
                <p className="truncate text-xs text-foreground" title={m.name}>{m.name || "image"}</p>
                <p className="text-xs font-light text-muted-foreground">{used.has(m.id) ? "In use" : "Not used"} · {(m.size / 1024).toFixed(0)} KB</p>
                <RemoveButton label={`Delete ${m.name || "image"}`} onClick={() => { if (!used.has(m.id) || window.confirm("This image is in use. Delete it anyway?")) void removeMedia(m.id); }} />
              </Card>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
