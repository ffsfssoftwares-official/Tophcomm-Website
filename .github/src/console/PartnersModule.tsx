import { Button } from "@/components/ui/button";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useConsole } from "./ctx";
import { Card, MediaField, Panel, RemoveButton, TextField } from "./ui";

export function PartnersModule() {
  const { draft, patch } = useConsole();
  const { mode, items } = draft.partners;
  return (
    <Panel title="Partners and clients" lead="Add the companies you want to name, with a logo or photo. Until you switch this on, the home page shows “To be announced” tiles and names nobody.">
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium text-foreground">What the home page shows</legend>
        {([["tba", "“To be announced” tiles"], ["show", "The partners listed below"]] as const).map(([v, label]) => (
          <label key={v} className="flex cursor-pointer items-center gap-3 text-sm text-foreground">
            <input type="radio" name="partners-mode" checked={mode === v} onChange={() => patch((d) => { d.partners.mode = v; })} className="h-4 w-4 accent-[hsl(var(--primary))]" />
            {label}
          </label>
        ))}
        {mode === "show" && items.length === 0 && <p role="status" className="text-xs text-muted-foreground">Nothing is listed yet, so visitors still see the “To be announced” tiles.</p>}
      </fieldset>

      <ul className="space-y-3">
        {items.map((p, i) => (
          <li key={p.id}>
            <Card>
              <div className="grid gap-4 md:grid-cols-2">
                <TextField label="Company name" value={p.name} max={80} onChange={(v) => patch((d) => { d.partners.items[i].name = v; })} />
                <TextField label="Website (optional)" value={p.url} placeholder="https://" onChange={(v) => patch((d) => { d.partners.items[i].url = v.trim(); })} hint="Full https:// link." />
              </div>
              <TextField label="Short caption (optional)" value={p.caption} max={120} onChange={(v) => patch((d) => { d.partners.items[i].caption = v; })} />
              <MediaField label="Logo or photo" value={p.logo} onChange={(id) => patch((d) => { d.partners.items[i].logo = id; })} />
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" disabled={i === 0} aria-label={`Move ${p.name} up`} onClick={() => patch((d) => { const [x] = d.partners.items.splice(i, 1); d.partners.items.splice(i - 1, 0, x); })}><ArrowUp /> Up</Button>
                <Button type="button" variant="outline" size="sm" disabled={i === items.length - 1} aria-label={`Move ${p.name} down`} onClick={() => patch((d) => { const [x] = d.partners.items.splice(i, 1); d.partners.items.splice(i + 1, 0, x); })}><ArrowDown /> Down</Button>
                <RemoveButton label={`Remove ${p.name}`} onClick={() => patch((d) => { d.partners.items.splice(i, 1); })} />
              </div>
            </Card>
          </li>
        ))}
      </ul>
      {items.length < 24 && (
        <Button type="button" variant="outline" onClick={() => patch((d) => { d.partners.items.push({ id: Math.random().toString(36).slice(2, 12).padEnd(8, "0"), name: "New partner", logo: "", url: "", caption: "" }); })}>
          Add a partner
        </Button>
      )}
    </Panel>
  );
}
