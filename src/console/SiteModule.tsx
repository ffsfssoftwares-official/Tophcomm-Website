import { SOCIAL_KEYS } from "../../shared/site-config";
import { SITE_DEFAULTS } from "@/config";
import { useConsole } from "./ctx";
import { Card, Panel, SelectField, TextField, Toggle } from "./ui";

const SOCIAL_LABEL: Record<string, string> = { linkedin: "LinkedIn", facebook: "Facebook", youtube: "YouTube", github: "GitHub", x: "X", instagram: "Instagram", tiktok: "TikTok", whatsapp: "WhatsApp (wa.me link)", messenger: "Messenger (m.me link)", telegram: "Telegram", threads: "Threads", pinterest: "Pinterest", reddit: "Reddit", discord: "Discord" };

export function SiteModule() {
  const { draft, patch } = useConsole();
  return (
    <Panel title="Site and contact" lead="Company details, public email addresses, social links and an optional site-wide notice.">
      <Card>
        <h2 className="text-base font-semibold text-foreground">Site notice</h2>
        <Toggle label="Show a notice at the top of every page" checked={draft.announcement.enabled} onChange={(v) => patch((d) => { d.announcement.enabled = v; })} hint="Visitors can dismiss it. It is never shown in the console." />
        <TextField label="Message" value={draft.announcement.text} max={160} onChange={(v) => patch((d) => { d.announcement.text = v; })} hint="Up to 160 characters." />
        <div className="grid gap-4 md:grid-cols-3">
          <TextField label="Link text (optional)" value={draft.announcement.linkLabel} max={40} onChange={(v) => patch((d) => { d.announcement.linkLabel = v; })} />
          <TextField label="Link (optional)" value={draft.announcement.url} placeholder="https://" onChange={(v) => patch((d) => { d.announcement.url = v.trim(); })} />
          <SelectField label="Style" value={draft.announcement.tone} onChange={(v) => patch((d) => { d.announcement.tone = v; })} options={[{ value: "info", label: "Neutral" }, { value: "success", label: "Brand" }, { value: "warning", label: "Attention" }]} />
        </div>
      </Card>
      <Card>
        <h2 className="text-base font-semibold text-foreground">Company</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <TextField label="Legal name" value={draft.company.legalName} placeholder={SITE_DEFAULTS.legalName} max={120} onChange={(v) => patch((d) => { d.company.legalName = v; })} />
          <TextField label="Registration number (optional)" value={draft.company.registration} max={60} onChange={(v) => patch((d) => { d.company.registration = v; })} />
          <TextField label="Public phone (optional)" value={draft.company.phone} max={30} onChange={(v) => patch((d) => { d.company.phone = v; })} hint="Digits, spaces and + ( ) - only." />
          <TextField label="Public address (optional)" value={draft.company.address} max={300} onChange={(v) => patch((d) => { d.company.address = v; })} />
        </div>
      </Card>
      <Card>
        <h2 className="text-base font-semibold text-foreground">Email addresses</h2>
        <p className="text-xs font-light text-muted-foreground">Blank fields use the default shown in grey.</p>
        <div className="grid gap-4 md:grid-cols-2">
          {(["hello", "sales", "support", "security", "privacy"] as const).map((k) => (
            <TextField key={k} label={k[0].toUpperCase() + k.slice(1)} type="email" value={draft.emails[k]} placeholder={SITE_DEFAULTS.emails[k]} onChange={(v) => patch((d) => { d.emails[k] = v.trim(); })} />
          ))}
        </div>
      </Card>
      <Card>
        <h2 className="text-base font-semibold text-foreground">Social links</h2>
        <p className="text-xs font-light text-muted-foreground">Full https:// links. Leave all blank to use the built-in LinkedIn, Facebook and YouTube links.</p>
        <div className="grid gap-4 md:grid-cols-2">
          {SOCIAL_KEYS.map((k) => (
            <TextField key={k} label={SOCIAL_LABEL[k]} value={draft.social[k] ?? ""} placeholder="https://" onChange={(v) => patch((d) => { const t = v.trim(); if (t) d.social[k] = t; else delete d.social[k]; })} />
          ))}
        </div>
      </Card>
    </Panel>
  );
}
