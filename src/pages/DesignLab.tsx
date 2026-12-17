import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Seo } from "@/components/Seo";
import { Button } from "@/components/ui/button";
import NotFound from "@/pages/NotFound";
import { useDesign } from "@/context/DesignContext";
import { useTheme } from "@/context/ThemeContext";
import { DESIGNS, type DesignId } from "@/lib/design";

/** A small, inert sample of the site in one design and theme. Scoped with its own data-design and data-theme. */
function Sample({ id, theme }: { id: DesignId; theme: "dark" | "light" }) {
  return (
    <div
      aria-hidden="true"
      data-design={id}
      data-theme={theme}
      className="rounded-lg border border-border bg-background p-5 text-foreground"
    >
      <p className="text-xs text-muted-foreground">{theme === "dark" ? "Dark theme" : "Light theme"}</p>
      <h3 className="mt-2 text-xl font-semibold leading-tight">Networks that stay up</h3>
      <p className="mt-2 text-sm font-light text-muted-foreground">Planning, build and support for telecom operators and enterprises.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <span className="inline-flex h-9 items-center rounded-md bg-foreground px-4 text-sm font-medium text-background">Get a quote</span>
        <span className="inline-flex h-9 items-center rounded-md border border-border px-4 text-sm text-foreground">Our services</span>
      </div>
      <div className="glass-card mt-4 rounded-lg p-3">
        <p className="text-sm font-medium text-primary">Site survey</p>
        <p className="text-xs font-light text-muted-foreground">Scheduled for review</p>
      </div>
    </div>
  );
}

function PinCommand({ id }: { id: DesignId }) {
  const [copied, setCopied] = useState(false);
  const line = `VITE_DESIGN=${id}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(line);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard can be blocked; the text is selectable below */
    }
  };
  return (
    <div className="flex items-center gap-2">
      <code className="select-all rounded-md border border-border bg-secondary px-3 py-2 text-xs text-foreground">{line}</code>
      <button
        type="button"
        onClick={copy}
        className="inline-flex h-9 items-center gap-2 rounded-md px-3 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
      >
        {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

export default function DesignLab() {
  const { design, defaultDesign, lab, setDesign, reset } = useDesign();
  const { theme, toggleTheme } = useTheme();
  if (!lab) return <NotFound />;
  const current = DESIGNS.find((d) => d.id === design);

  return (
    <>
      <Seo title="Design lab" path="/design-lab" noindex description="Compare the design concepts for the Tophcomm Systems website and choose the final one." />
      <section className="section-pad">
        <div className="container-x">
          <h1 className="h-display text-4xl md:text-6xl">Design lab</h1>
          <p className="mt-5 max-w-2xl text-base font-light text-muted-foreground md:text-lg">
            Four design concepts, each with a dark and a light theme. Preview one across the whole site, compare them here, then pin the one you pick as the final design.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3" role="status" aria-live="polite">
            <p className="text-sm text-foreground">
              Previewing <strong className="font-semibold">{current?.name}</strong> in the {theme} theme.
              {design !== defaultDesign && <span className="text-muted-foreground"> Visitors currently get {DESIGNS.find((d) => d.id === defaultDesign)?.name}.</span>}
            </p>
            <Button variant="heroOutline" size="sm" onClick={toggleTheme}>
              Switch to {theme === "dark" ? "light" : "dark"} theme
            </Button>
            {design !== defaultDesign && (
              <Button variant="heroOutline" size="sm" onClick={reset}>
                Back to the build default
              </Button>
            )}
          </div>

          <div className="mt-14 space-y-16">
            {DESIGNS.map((d) => (
              <section key={d.id} aria-labelledby={`lab-${d.id}`} data-design-card={d.id}>
                <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                  <div className="max-w-xl">
                    <h2 id={`lab-${d.id}`} className="text-2xl font-semibold tracking-tight text-foreground">
                      {d.name}
                    </h2>
                    <p className="mt-2 text-sm font-light text-muted-foreground">{d.detail}</p>
                  </div>
                  <Button
                    variant={design === d.id ? "heroOutline" : "hero"}
                    size="sm"
                    aria-pressed={design === d.id}
                    disabled={design === d.id}
                    onClick={() => setDesign(d.id)}
                  >
                    {design === d.id ? "Previewing now" : `Preview ${d.name}`}
                  </Button>
                </div>
                <div className="mt-6 grid gap-4 md:grid-cols-2">
                  <Sample id={d.id} theme="dark" />
                  <Sample id={d.id} theme="light" />
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <p className="text-xs font-light text-muted-foreground">Make it the final design for visitors:</p>
                  <PinCommand id={d.id} />
                </div>
              </section>
            ))}
          </div>

          <div className="glass-card mt-20 max-w-3xl rounded-xl p-6 md:p-8">
            <h2 className="text-xl font-semibold text-foreground">How to pin the final design</h2>
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm font-light text-muted-foreground">
              <li>In the GitHub repository, open Settings, then Secrets and variables, then Actions, then Variables.</li>
              <li>Add a variable named <code className="text-foreground">VITE_DESIGN</code> with the id of the concept you picked.</li>
              <li>Deploy. The pinned design applies to every visitor.</li>
              <li>When you set <code className="text-foreground">VITE_SITE_LIVE=true</code> for launch, this lab and the design picker switch off. To keep them for a private preview, also set <code className="text-foreground">VITE_DESIGN_LAB=true</code>.</li>
            </ol>
          </div>
        </div>
      </section>
    </>
  );
}
