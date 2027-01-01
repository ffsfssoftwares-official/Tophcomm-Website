import { useState } from "react";
import { CONTENT_FIELDS, FIELD_LIMITS, type CollectionKey } from "../../shared/site-config";
import { pristineItems } from "@/lib/site-config";
import { Button } from "@/components/ui/button";
import { useConsole } from "./ctx";
import { Card, MediaField, Panel, RemoveButton, TextField, Toggle } from "./ui";

const LABELS: Record<CollectionKey, string> = { services: "Services", products: "Products", solutions: "Solutions", insights: "Insights", team: "Team" };
const TITLE_FIELD: Record<CollectionKey, string> = { services: "title", products: "name", solutions: "title", insights: "title", team: "name" };
const FIELD_LABEL: Record<string, string> = { title: "Title", name: "Name", tagline: "Tagline", summary: "Summary", excerpt: "Excerpt", role: "Role", bio: "Biography" };
const LONG = new Set(["summary", "excerpt", "bio"]);

export function ContentModule() {
  const { draft, patch } = useConsole();
  const [tab, setTab] = useState<CollectionKey>("services");
  const [open, setOpen] = useState<string>("");
  const [q, setQ] = useState("");
  const titleField = TITLE_FIELD[tab];
  const needle = q.trim().toLowerCase();
  const items = pristineItems(tab).filter((it) => !needle || `${it[titleField]} ${it.slug}`.toLowerCase().includes(needle));

  return (
    <Panel title="Content" lead="Show or hide each item and rewrite its wording. A blank field keeps the original text. Hidden items disappear from pages, menus and search.">
      <div role="tablist" aria-label="Content type" className="flex flex-wrap gap-2">
        {(Object.keys(LABELS) as CollectionKey[]).map((k) => (
          <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => { setTab(k); setOpen(""); }} className={`rounded-md border px-3 py-2 text-sm ${tab === k ? "border-primary text-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}>
            {LABELS[k]}
          </button>
        ))}
      </div>

      <TextField label="Find an item" value={q} onChange={setQ} placeholder="Type part of a name" />
      {items.length === 0 && <p role="status" className="text-sm font-light text-muted-foreground">Nothing matches “{q}”.</p>}
      <ul className="space-y-3">
        {items.map((it) => {
          const key = `${tab}:${it.slug}`;
          const hidden = draft.content.hidden.includes(key);
          const ov = draft.content.overrides[key] ?? {};
          const isOpen = open === key;
          const shown = String(ov[titleField] || it[titleField] || it.slug);
          return (
            <li key={key}>
              <Card className="!space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Toggle
                    label={shown}
                    checked={!hidden}
                    onChange={(v) => patch((d) => {
                      d.content.hidden = d.content.hidden.filter((h) => h !== key);
                      if (!v) d.content.hidden.push(key);
                    })}
                    hint={hidden ? "Hidden from the site" : "Visible"}
                  />
                  <Button type="button" variant="outline" size="sm" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? "" : key)}>
                    {isOpen ? "Close" : "Edit text"}
                  </Button>
                </div>
                {isOpen && (
                  <div className="space-y-4 border-t border-border pt-4">
                    {(CONTENT_FIELDS[tab] as readonly string[]).map((f) => (
                      <TextField
                        key={f}
                        label={FIELD_LABEL[f] ?? f}
                        value={ov[f] ?? ""}
                        max={FIELD_LIMITS[f]}
                        multiline={LONG.has(f)}
                        placeholder={String(it[f] ?? "")}
                        onChange={(v) => patch((d) => {
                          const cur = { ...(d.content.overrides[key] ?? {}) };
                          if (v.trim()) cur[f] = v; else delete cur[f];
                          if (Object.keys(cur).length) d.content.overrides[key] = cur; else delete d.content.overrides[key];
                        })}
                      />
                    ))}
                    {tab === "team" && (
                      <MediaField
                        label="Photo"
                        value={draft.content.photos[key] ?? ""}
                        onChange={(id) => patch((d) => { if (id) d.content.photos[key] = id; else delete d.content.photos[key]; })}
                      />
                    )}
                  </div>
                )}
              </Card>
            </li>
          );
        })}
      </ul>

      {tab === "team" && (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-foreground">Additional team members</h2>
          {draft.content.extraTeam.map((m, i) => (
            <Card key={m.id}>
              <div className="grid gap-4 md:grid-cols-2">
                <TextField label="Name" value={m.name} max={120} onChange={(v) => patch((d) => { d.content.extraTeam[i].name = v; })} />
                <TextField label="Role" value={m.role} max={140} onChange={(v) => patch((d) => { d.content.extraTeam[i].role = v; })} />
              </div>
              <TextField label="Biography" multiline value={m.bio} max={1200} onChange={(v) => patch((d) => { d.content.extraTeam[i].bio = v; })} />
              <MediaField label="Photo" value={m.photo} onChange={(id) => patch((d) => { d.content.extraTeam[i].photo = id; })} />
              <RemoveButton label={`Remove ${m.name || "team member"}`} onClick={() => patch((d) => { d.content.extraTeam.splice(i, 1); })} />
            </Card>
          ))}
          {draft.content.extraTeam.length < 12 && (
            <Button type="button" variant="outline" onClick={() => patch((d) => { d.content.extraTeam.push({ id: Math.random().toString(36).slice(2, 12).padEnd(8, "0"), name: "New team member", role: "", bio: "", photo: "" }); })}>
              Add a team member
            </Button>
          )}
        </div>
      )}
    </Panel>
  );
}
