import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, Download, FileCheck2, MonitorDown, Wifi, WifiOff } from "lucide-react";
import { DOWNLOADS, RELEASE_VERSION, type DownloadItem } from "@/data/downloads";
import { Seo } from "@/components/Seo";
import { PageHeader } from "@/components/PageHeader";
import { Reveal } from "@/components/Reveal";
import { CtaBand } from "@/components/sections/CtaBand";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/form-controls";
import { breadcrumbLd } from "@/lib/seo";
import { externalLinkProps, safeUrl } from "@/lib/security";

function Checksum({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  if (!value) return <span className="text-muted-foreground">Published with the release</span>;
  return (
    <span className="flex items-center gap-2">
      <code className="break-all rounded bg-muted px-2 py-1 text-[11px] text-foreground/90">{value}</code>
      <button
        type="button"
        aria-label="Copy checksum"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1800);
          } catch {
            /* clipboard unavailable */
          }
        }}
        className="shrink-0 rounded p-1.5 text-muted-foreground transition-colors hover:text-foreground"
      >
        {copied ? <Check className="h-4 w-4 text-primary" /> : <Copy className="h-4 w-4" />}
      </button>
    </span>
  );
}

function DownloadCard({ item }: { item: DownloadItem }) {
  return (
    <article className="glass-card flex h-full min-w-0 flex-col p-6">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge tone={item.edition === "web" ? "blue" : "orange"}>
          {item.edition === "web" ? (
            <>
              <Wifi className="mr-1.5 h-3 w-3" aria-hidden="true" /> Web-based
            </>
          ) : (
            <>
              <WifiOff className="mr-1.5 h-3 w-3" aria-hidden="true" /> Standalone
            </>
          )}
        </Badge>
        <Badge>{item.fileName.endsWith(".msi") ? "MSI" : "EXE"}</Badge>
        <Badge>v{RELEASE_VERSION}</Badge>
      </div>
      <h3 className="text-lg font-semibold text-foreground">{item.title}</h3>
      <p className="mt-2 text-sm font-light leading-relaxed text-muted-foreground">{item.description}</p>

      <dl className="mt-5 space-y-3 text-xs">
        <div>
          <dt className="mb-1 font-medium uppercase tracking-widest text-muted-foreground">File</dt>
          <dd className="break-words font-light text-foreground/90">
            {item.fileName} · {item.size}
          </dd>
        </div>
        <div>
          <dt className="mb-1 font-medium uppercase tracking-widest text-muted-foreground">SHA-256</dt>
          <dd className="font-light">
            <Checksum value={item.sha256} />
          </dd>
        </div>
        <div>
          <dt className="mb-1 font-medium uppercase tracking-widest text-muted-foreground">Requirements</dt>
          <dd>
            <ul className="space-y-0.5 font-light text-foreground/80">
              {item.requirements.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </dd>
        </div>
      </dl>

      <div className="mt-6 flex-1" />
      {item.available && item.url ? (
        <Button asChild>
          <a href={safeUrl(item.url)} download {...externalLinkProps}>
            <Download /> Download
          </a>
        </Button>
      ) : (
        <Button disabled variant="secondary">
          Coming soon
        </Button>
      )}
    </article>
  );
}

export default function Downloads() {
  const installers = DOWNLOADS.filter((d) => d.kind === "installer");
  return (
    <>
      <Seo
        title="Downloads"
        description="Download the Tophcomm Systems Windows installer in web-based or standalone editions, with SHA-256 checksums for verification."
        path="/downloads"
        jsonLd={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "Downloads", path: "/downloads" }])]}
      />
      <PageHeader
        eyebrow="Downloads"
        title={
          <>
            Install it your way: <span className="text-primary">online or offline.</span>
          </>
        }
        lead="Windows installers in two editions. Verify every file against its SHA-256 checksum before you run it."
        crumbs={[{ label: "Downloads" }]}
      />

      <section className="section-pad bg-background" aria-label="Windows installers">
        <div className="container-x">
          <div className="mb-10 grid gap-5 md:grid-cols-2">
            <Reveal className="glass-card flex gap-4 p-6">
              <Wifi className="mt-1 h-6 w-6 shrink-0 text-blue-text" aria-hidden="true" />
              <div>
                <h2 className="font-semibold text-foreground">Web-based edition</h2>
                <p className="mt-1 text-sm font-light text-muted-foreground">Always current. Opens the live site in a locked-down window that can only reach tophcomm.systems.</p>
              </div>
            </Reveal>
            <Reveal delay={0.08} className="glass-card flex gap-4 p-6">
              <WifiOff className="mt-1 h-6 w-6 shrink-0 text-orange-text" aria-hidden="true" />
              <div>
                <h2 className="font-semibold text-foreground">Standalone edition</h2>
                <p className="mt-1 text-sm font-light text-muted-foreground">Runs fully offline from bundled files. Best for site offices and restricted networks.</p>
              </div>
            </Reveal>
          </div>

          <ul className="grid gap-5 md:grid-cols-2">
            {installers.map((d, i) => (
              <Reveal as="li" key={d.id} delay={(i % 2) * 0.07} className="min-w-0">
                <DownloadCard item={d} />
              </Reveal>
            ))}
          </ul>

          <div className="mt-12 grid gap-5 lg:grid-cols-2">
            <div className="glass-card min-w-0 p-6">
              <FileCheck2 className="mb-3 h-6 w-6 text-primary" aria-hidden="true" />
              <h2 className="text-lg font-semibold text-foreground">Verify your download</h2>
              <p className="mt-2 text-sm font-light text-muted-foreground">In PowerShell, run the command below and compare the result with the checksum shown above.</p>
              <pre
                tabIndex={0}
                aria-label="PowerShell verification command"
                className="mt-3 max-w-full overflow-x-auto rounded-lg bg-muted p-3 text-xs text-foreground/90"
              >
                <code>Get-FileHash .\Tophcomm-Systems-Setup-x64.exe -Algorithm SHA256</code>
              </pre>
            </div>
            <div className="glass-card min-w-0 p-6">
              <MonitorDown className="mb-3 h-6 w-6 text-primary" aria-hidden="true" />
              <h2 className="text-lg font-semibold text-foreground">About Windows SmartScreen</h2>
              <p className="mt-2 text-sm font-light text-muted-foreground">
                New publishers can see a SmartScreen prompt until code-signing reputation builds. Installers are signed when a certificate is configured; always verify the checksum. Questions? See{" "}
                <Link to="/security" className="text-primary underline underline-offset-4">
                  Security
                </Link>
                .
              </p>
            </div>
          </div>

          <p className="mt-10 text-sm font-light text-muted-foreground">
            Looking for the <Link to="/products/fs-erp" className="text-primary underline underline-offset-4">FS Softwares ERP</Link> installer? It is distributed to licensed customers during onboarding. <Link to="/contact?topic=Products%20%26%20demo" className="text-primary underline underline-offset-4">Request access</Link>.
          </p>
        </div>
      </section>
      <CtaBand />
    </>
  );
}
