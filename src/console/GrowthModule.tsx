import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { SITE } from "@/config";
import { useConsole } from "./ctx";
import { Card, Panel, SelectField, TextField } from "./ui";
import { pingIndexNow, sitemapUrls } from "./growthApi";
import { PAGES, PLATFORMS, trackedLink } from "./growthLinks";

const lead = "Be found and be easy to share. Tracked links tell you which platform brings visitors. Search targets tell search engines what you want to be known for. The ping tells Bing and others about new pages.";
const SUGGESTED = [
  "Tophcomm Systems", "FS Softwares", "FS ERP",
  "Telecom infrastructure services Philippines", "Network deployment and optimization", "Cybersecurity and compliance advisory",
  "ERP for construction companies", "Construction ERP software", "Project costing software", "Procurement software for contractors",
  "Enterprise software development", "ERP implementation and integration", "Project and program management consulting",
];
const CHECKS = [
  { id: "gsc", text: "Add tophcomm.systems as a Domain property in Google Search Console (verify with the DNS TXT record the launcher can add for you)." },
  { id: "sitemap", text: "In Search Console, open Sitemaps and submit sitemap.xml." },
  { id: "bing", text: "In Bing Webmaster Tools, import the site from Search Console, then submit the sitemap there too." },
  { id: "profiles", text: "Fill in every social profile with the same name, logo and website link, and use a tracked link as the website address." },
  { id: "gbp", text: "If you have an office or a service area people search by, create a Google Business Profile (it must be a real, verifiable business)." },
  { id: "directories", text: "List the company in two or three reputable business directories and on the LinkedIn company page, using the exact same name and address each time." },
];
const KEY = "tophcomm-growth-checks";
const readChecks = (): Record<string, boolean> => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };

export function GrowthModule() {
  const { draft, patch, notify } = useConsole();
  const [platform, setPlatform] = useState("linkedin");
  const [path, setPath] = useState("/");
  const [custom, setCustom] = useState("");
  const [campaign, setCampaign] = useState("");
  const [targets, setTargets] = useState(draft.seo.targets.join("\n"));
  const [pinging, setPinging] = useState(false);
  const [result, setResult] = useState("");
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  useEffect(() => { setChecks(readChecks()); }, []);

  const finalPath = path === "__custom" ? custom : path;
  const link = useMemo(() => trackedLink(SITE.url, finalPath, platform, campaign), [finalPath, platform, campaign]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); notify("Link copied.", "ok"); } catch { notify("Could not copy. Select the link and copy it by hand.", "error"); }
  };

  const parsed = targets.split("\n").map((t) => t.trim()).filter((t) => t.length >= 3);
  const unique = [...new Set(parsed)].slice(0, 30);
  const applyTargets = () => {
    patch((d) => { d.seo.targets = unique; });
    notify(`${unique.length} search targets are in your draft. Press Publish at the top to put them live.`, "ok");
  };
  const addSuggested = () => setTargets([...new Set([...parsed, ...SUGGESTED])].slice(0, 30).join("\n"));

  const ping = async () => {
    setPinging(true); setResult("");
    const urls = await sitemapUrls();
    if (urls.length === 0) { setPinging(false); setResult("Could not read the sitemap. Open the site's sitemap.xml in a tab to check it exists."); return; }
    const r = await pingIndexNow(urls);
    setPinging(false);
    if (r.ok) setResult(`Sent ${r.count ?? urls.length} page addresses to Bing, Yandex and the other IndexNow search engines.`);
    else if (r.error === "wait") setResult(`Please wait about ${Math.ceil((r.retryInSeconds ?? 600) / 60)} more minutes before sending again.`);
    else if (r.error === "signin") setResult("Your sign-in has expired. Sign in again and retry.");
    else if (r.status === 403 || r.status === 422) setResult(`The search engine did not accept the site key (status ${r.status}). Publish the latest site build first, so the key file is online, then retry.`);
    else setResult(`The search engines did not accept it (status ${r.status ?? "none"}). Try again later.`);
  };
  const toggle = (id: string) => {
    const next = { ...checks, [id]: !checks[id] };
    setChecks(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* remembered only when the browser allows it */ }
  };
  const done = CHECKS.filter((c) => checks[c.id]).length;
  const connected = Object.keys(draft.social).length;

  return (
    <Panel title="Growth" lead={lead}>
      <Card>
        <h2 className="text-base font-semibold text-foreground">Tracked links</h2>
        <p className="text-sm font-light text-muted-foreground">Use these when you post or put the website in a profile. Visits show up in Insights under Sources and Campaigns.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Where will you share it?" value={platform} onChange={setPlatform} options={PLATFORMS.map((p) => ({ value: p.id, label: p.label }))} />
          <SelectField label="Which page?" value={path} onChange={setPath} options={[...PAGES.map((p) => ({ value: p.path, label: p.label })), { value: "__custom", label: "Another page…" }]} />
          {path === "__custom" && <TextField label="Page path" value={custom} onChange={setCustom} placeholder="/insights/choosing-an-erp-for-construction/" hint="Starts with a slash. Letters, numbers, dashes and slashes only." />}
          <TextField label="Campaign name (optional)" value={campaign} onChange={setCampaign} placeholder="launch-week" max={60} />
        </div>
        <div>
          <p className="text-xs font-medium text-muted-foreground">Your link</p>
          <p data-testid="growth-link" className="mt-1 break-all rounded-md border border-border bg-muted/50 px-3 py-2 text-sm text-foreground">{link || "Enter a valid page path to see the link."}</p>
        </div>
        <Button type="button" size="sm" data-testid="growth-copy" disabled={!link} onClick={() => void copy()}>Copy link</Button>
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-foreground">Search targets</h2>
        <p className="text-sm font-light text-muted-foreground">One topic per line, up to 30. They are published as what the company is known for, which helps search engines connect the site to these topics. No setting can guarantee a ranking, so keep the wording true to what you sell.</p>
        <TextField label="Topics" value={targets} onChange={setTargets} multiline max={2400} hint={`${unique.length} of 30 topics. Empty means the built-in list is used.`} />
        <div className="flex flex-wrap gap-3">
          <Button type="button" size="sm" data-testid="growth-targets" onClick={applyTargets}>Add to draft</Button>
          <Button type="button" variant="outline" size="sm" onClick={addSuggested}>Add the suggested list</Button>
        </div>
        <p className="text-xs font-light text-muted-foreground">The page titles and descriptions themselves are part of the site build. Ask for a wording pass when you want a page tuned to a topic.</p>
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-foreground">Tell search engines about new pages</h2>
        <p className="text-sm font-light text-muted-foreground">Sends every page in your sitemap to Bing, Yandex and other IndexNow search engines. Google does not use this: it reads the sitemap you submit in Search Console.</p>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" size="sm" data-testid="growth-ping" disabled={pinging} onClick={() => void ping()}>{pinging ? "Sending…" : "Send my pages now"}</Button>
          {result && <p role="status" data-testid="growth-ping-result" className="text-sm text-muted-foreground">{result}</p>}
        </div>
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-foreground">Social channels</h2>
        <p className="text-sm text-muted-foreground" data-testid="growth-social">{connected} of 14 networks are linked. Add or remove links under Site and contact. Anything you add shows in the footer and in the organisation data search engines read.</p>
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-foreground">Search checklist ({done} of {CHECKS.length})</h2>
        <ul className="space-y-2">
          {CHECKS.map((c) => (
            <li key={c.id}>
              <label className="flex cursor-pointer items-start gap-3 text-sm text-foreground">
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]" checked={!!checks[c.id]} onChange={() => toggle(c.id)} />
                <span>{c.text}</span>
              </label>
            </li>
          ))}
        </ul>
        <p className="text-xs font-light text-muted-foreground">Ticks are remembered in this browser only.</p>
      </Card>
    </Panel>
  );
}
