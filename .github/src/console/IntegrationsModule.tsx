import { useConsole } from "./ctx";
import { Card, Panel, TextField } from "./ui";

export function IntegrationsModule() {
  const { draft, patch } = useConsole();
  const i = draft.integrations;
  return (
    <Panel title="Integrations and analytics" lead="Public identifiers only. Secret keys (the Turnstile secret, the email key) never go here: they stay in Cloudflare.">
      <Card>
        <h2 className="text-base font-semibold text-foreground">Forms and booking</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <TextField label="Turnstile site key" value={i.turnstileSiteKey} placeholder="0x4AAAAAAA…" onChange={(v) => patch((d) => { d.integrations.turnstileSiteKey = v.trim(); })} hint="The public SITE key from Cloudflare Turnstile. Never paste the secret key." />
          <TextField label="Cal.com booking link" value={i.calLink} placeholder="tophcomm/discovery-call" onChange={(v) => patch((d) => { d.integrations.calLink = v.trim(); })} hint="username/event, no https://." />
        </div>
      </Card>
      <Card>
        <h2 className="text-base font-semibold text-foreground">Visitor analytics</h2>
        <TextField label="Cloudflare Web Analytics token" value={i.cfAnalyticsToken} placeholder="32 characters" onChange={(v) => patch((d) => { d.integrations.cfAnalyticsToken = v.trim(); })} hint="Counts visits with no cookies and no personal data, so it needs no consent. Recommended." />
        <TextField label="Google Analytics 4 measurement ID (optional)" value={i.ga4Id} placeholder="G-ABC123XYZ" onChange={(v) => patch((d) => { d.integrations.ga4Id = v.trim().toUpperCase(); })} hint="Adds a consent banner. GA4 loads only if the visitor accepts, and never when their browser sends Do Not Track or Global Privacy Control. Nothing is tracked inside this console." />
      </Card>
    </Panel>
  );
}
