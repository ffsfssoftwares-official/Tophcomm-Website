import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useConsole } from "./ctx";
import { Card, Panel, Toggle } from "./ui";
import { loadInsights, setAnalyticsEnabled, type Dim, type Insights } from "./insightsApi";

const nf = new Intl.NumberFormat("en");
const secs = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${Math.round(s)} s`);
function change(cur: number, prev: number, days: number): string {
  if (!prev) return cur ? "No earlier data to compare" : "";
  const p = Math.round(((cur - prev) / prev) * 100);
  return `${p >= 0 ? "Up" : "Down"} ${Math.abs(p)}% on the previous ${days} days`;
}

function Kpi({ label, value, note, id }: { label: string; value: string; note?: string; id?: string }) {
  return (
    <div className="glass-card p-4" data-testid={id}>
      <p className="text-xs font-light text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-foreground">{value}</p>
      {note && <p className="mt-1 text-xs font-light text-muted-foreground">{note}</p>}
    </div>
  );
}

function DailyChart({ daily }: { daily: Insights["daily"] }) {
  if (!daily.length) return null;
  const max = Math.max(1, ...daily.map((d) => d.visitors));
  const W = 600, H = 130, gap = 3, bw = Math.max(2, (W - gap * (daily.length - 1)) / daily.length);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={`Visitors per day, from ${daily[0].d} to ${daily[daily.length - 1].d}. Busiest day ${max} visitors.`} className="h-auto w-full">
        {daily.map((d, i) => {
          const h = Math.max(1, (d.visitors / max) * H);
          return <rect key={d.d} x={i * (bw + gap)} y={H - h} width={bw} height={h} rx={2} fill="hsl(var(--primary))" opacity={0.85}><title>{`${d.d}: ${d.visitors} visitors, ${d.pv} page views`}</title></rect>;
        })}
        <text x={0} y={H + 14} fontSize="10" fill="hsl(var(--muted-foreground))">{daily[0].d}</text>
        <text x={W} y={H + 14} fontSize="10" textAnchor="end" fill="hsl(var(--muted-foreground))">{daily[daily.length - 1].d}</text>
      </svg>
      <details className="mt-2 text-xs text-muted-foreground">
        <summary className="cursor-pointer">Show as a table</summary>
        <table className="mt-2 w-full text-left"><thead><tr><th className="py-1 pr-3 font-medium">Day</th><th className="py-1 pr-3 font-medium">Visitors</th><th className="py-1 font-medium">Page views</th></tr></thead>
          <tbody>{daily.map((d) => <tr key={d.d}><td className="py-0.5 pr-3">{d.d}</td><td className="pr-3">{d.visitors}</td><td>{d.pv}</td></tr>)}</tbody></table>
      </details>
    </div>
  );
}

function DimCard({ title, rows, hint, testId }: { title: string; rows: Dim[]; hint?: string; testId?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.v));
  return (
    <Card className="!space-y-3" >
      <div>
        <h3 className="text-sm font-semibold text-foreground" data-testid={testId}>{title}</h3>
        {hint && <p className="text-xs font-light text-muted-foreground">{hint}</p>}
      </div>
      {rows.length === 0 ? <p className="text-xs font-light text-muted-foreground">No data yet.</p> : (
        <table className="w-full text-sm"><caption className="sr-only">{title}</caption>
          <thead className="sr-only"><tr><th>Name</th><th>Visitors</th><th>Page views</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.k} className="align-top">
                <td className="py-1 pr-3 text-foreground"><span className="block break-words">{r.k}</span>
                  <span className="mt-1 block h-1 rounded bg-secondary" aria-hidden="true"><span className="block h-1 rounded bg-primary" style={{ width: `${Math.max(3, (r.v / max) * 100)}%` }} /></span></td>
                <td className="w-12 py-1 pr-2 text-right tabular-nums text-foreground" title="Visitors">{nf.format(r.v)}</td>
                <td className="w-12 py-1 text-right tabular-nums text-muted-foreground" title="Page views">{nf.format(r.pv)}</td>
              </tr>
            ))}
          </tbody></table>
      )}
    </Card>
  );
}

export function InsightsModule() {
  const { notify } = useConsole();
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Insights | null>(null);
  const [error, setError] = useState<{ message: string; notSetUp?: boolean } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (d: number) => {
    setLoading(true);
    const r = await loadInsights(d);
    if (r.ok) { setData(r.data); setError(null); } else { setError({ message: r.message, notSetUp: r.notSetUp }); }
    setLoading(false);
  }, []);
  useEffect(() => { void load(days); }, [days, load]);

  const toggle = async (v: boolean) => {
    if (!data) return;
    setData({ ...data, enabled: v });
    if (await setAnalyticsEnabled(v)) notify(v ? "Visit recording is on." : "Visit recording is off. Nothing new is counted.", "ok");
    else { setData(data); notify("Could not change the setting.", "error"); }
  };

  const lead = "Who visits, where they come from and what they do. Counted on your own Cloudflare account, with no cookies and no IP addresses stored.";
  if (error?.notSetUp) {
    return (
      <Panel title="Insights" lead={lead}>
        <Card>
          <h2 className="text-base font-semibold text-foreground">Analytics is not set up yet</h2>
          <p className="text-sm font-light text-muted-foreground">Double-click <strong>ADD-AI-ANALYTICS.bat</strong> in your project folder. It creates the analytics database and takes about four minutes. Then run <strong>GO-LIVE.bat -Only github,deploy</strong> so the website starts counting.</p>
        </Card>
      </Panel>
    );
  }
  if (error) return <Panel title="Insights" lead={lead}><p role="alert" className="text-sm text-destructive">{error.message}</p></Panel>;
  if (!data) return <Panel title="Insights" lead={lead}><p role="status" className="text-sm text-muted-foreground">Loading insights…</p></Panel>;
  const t = data.totals;
  const empty = t.pageViews === 0;

  return (
    <Panel title="Insights" lead={lead}>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Time range" className="flex gap-2">
            {[7, 30, 90].map((d) => (
              <Button key={d} type="button" size="sm" variant={days === d ? "default" : "outline"} aria-pressed={days === d} onClick={() => setDays(d)} data-testid={`range-${d}`}>Last {d} days</Button>
            ))}
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => void load(days)} disabled={loading}>{loading ? "Refreshing" : "Refresh"}</Button>
        </div>
        <Toggle label="Record visits" checked={data.enabled} onChange={(v) => void toggle(v)} hint="Off stops all counting at once. Existing numbers stay. Visitors who send Do Not Track or Global Privacy Control are never counted." />
      </Card>

      {empty && (
        <Card><p role="status" className="text-sm font-light text-muted-foreground" data-testid="insights-empty">No visits have been recorded in this period yet. If the website has not been redeployed since analytics was added, run <strong>GO-LIVE.bat -Only github,deploy</strong>. Your own visits count too, except from the console.</p></Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi id="kpi-visitors" label="Visitors" value={nf.format(t.visitors)} note={change(t.visitors, t.prevVisitors, data.days)} />
        <Kpi id="kpi-views" label="Page views" value={nf.format(t.pageViews)} note={change(t.pageViews, t.prevPageViews, data.days)} />
        <Kpi id="kpi-sessions" label="Visits (sessions)" value={nf.format(t.sessions)} note={`${t.pagesPerSession.toFixed(1)} pages per visit`} />
        <Kpi id="kpi-live" label="On the site now" value={nf.format(data.live)} note="Last 5 minutes" />
        <Kpi id="kpi-time" label="Active time per visit" value={secs(t.activeSecondsPerSession)} note="Time the page was in view" />
        <Kpi id="kpi-scroll" label="Average scroll depth" value={`${Math.round(t.avgScrollPercent)}%`} note="How far down pages are read" />
      </div>
      <p className="text-xs font-light text-muted-foreground">A visitor is counted once per day. Someone who returns on another day counts again, because the site deliberately cannot recognise people across days.</p>

      <Card>
        <h2 className="text-base font-semibold text-foreground">Visitors per day</h2>
        {data.daily.length ? <DailyChart daily={data.daily} /> : <p className="text-sm font-light text-muted-foreground">No data yet.</p>}
      </Card>

      <h2 className="text-lg font-semibold text-foreground">What people look at</h2>
      <div className="grid gap-4 lg:grid-cols-3">
        <DimCard title="Top pages" rows={data.pages} testId="dim-pages" />
        <DimCard title="Landing pages" rows={data.entryPages} hint="Where visits start" />
        <DimCard title="Exit pages" rows={data.exitPages} hint="Where visits end" />
      </div>
      <h2 className="text-lg font-semibold text-foreground">Where they come from</h2>
      <div className="grid gap-4 lg:grid-cols-3">
        <DimCard title="Channels" rows={data.channels} hint="Search, social, email, referral, paid or direct" testId="dim-channels" />
        <DimCard title="Referring sites" rows={data.referrers} />
        <DimCard title="Campaigns" rows={data.campaigns} hint="From utm_ tags on your links" />
      </div>
      <h2 className="text-lg font-semibold text-foreground">Who they are</h2>
      <div className="grid gap-4 lg:grid-cols-3">
        <DimCard title="Countries" rows={data.countries} testId="dim-countries" />
        <DimCard title="Regions" rows={data.regions} />
        <DimCard title="Cities" rows={data.cities} />
        <DimCard title="Networks" rows={data.networks} hint="The internet provider or company network" />
        <DimCard title="Languages" rows={data.languages} />
      </div>
      <h2 className="text-lg font-semibold text-foreground">What they use</h2>
      <div className="grid gap-4 lg:grid-cols-3">
        <DimCard title="Devices" rows={data.devices} />
        <DimCard title="Browsers" rows={data.browsers} />
        <DimCard title="Operating systems" rows={data.systems} />
        <DimCard title="Screen sizes" rows={data.screens} />
      </div>
      <h2 className="text-lg font-semibold text-foreground">What they do</h2>
      <div className="grid gap-4 lg:grid-cols-3">
        <DimCard title="Actions" rows={data.events} hint="Forms sent, booking opened, searches, downloads, outbound links, chat" testId="dim-events" />
        <DimCard title="Action details" rows={data.eventLabels} />
        <DimCard title="AI assistant" rows={data.chat} hint="open = chats started, msg = questions answered, lead = hand-overs" />
      </div>
    </Panel>
  );
}
