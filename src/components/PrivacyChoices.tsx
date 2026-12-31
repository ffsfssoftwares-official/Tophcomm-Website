import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { analyticsOptional, getConsent, privacySignal, setConsent } from "@/lib/analytics";
import { getPrefs, setPrefs, type Prefs } from "@/lib/prefs";

function Row({ id, label, hint, checked, disabled, onChange }: { id: string; label: string; hint: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start gap-3 rounded-md border border-border p-3">
      <input id={id} type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-[hsl(var(--primary))]" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} aria-describedby={`${id}-hint`} />
      <div>
        <label htmlFor={id} className="text-sm font-medium text-foreground">{label}</label>
        <p id={`${id}-hint`} className="mt-1 text-xs font-light leading-relaxed text-muted-foreground">{hint}</p>
      </div>
    </div>
  );
}

/** Footer > Privacy choices. Visit counting and the third-party 3D scene can be switched off at any time; nothing here needs an account. */
export function PrivacyChoices() {
  const [open, setOpen] = useState(false);
  const [prefs, setLocal] = useState<Prefs>(getPrefs());
  const [ga, setGa] = useState(getConsent() === "granted");
  const signal = privacySignal();
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const show = () => { opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setLocal(getPrefs()); setGa(getConsent() === "granted"); setOpen(true); };
    window.addEventListener("tophcomm-open-privacy", show);
    return () => window.removeEventListener("tophcomm-open-privacy", show);
  }, []);

  const change = (p: Partial<Prefs>) => { setPrefs(p); setLocal(getPrefs()); };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        className="max-h-[92vh] max-w-lg overflow-y-auto"
        // This dialog is opened by an event from a footer button, so Radix has no trigger to return to. Give focus back to the button that opened it.
        onCloseAutoFocus={(e) => { e.preventDefault(); opener.current?.focus(); }}
      >
        <DialogHeader>
          <DialogTitle>Privacy choices</DialogTitle>
          <DialogDescription>Change these at any time. They apply straight away and are remembered only in this browser.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Row
            id="pc-analytics"
            label="Count my visits (our own analytics)"
            hint={signal ? "Your browser already sends Do Not Track or Global Privacy Control, so nothing is counted." : "We count page views on our own systems with no cookies and no stored IP address. Turn this off and nothing about your visit is counted."}
            checked={prefs.analytics && !signal}
            disabled={signal}
            onChange={(v) => change({ analytics: v })}
          />
          {analyticsOptional() && (
            <Row
              id="pc-ga"
              label="Google Analytics (optional)"
              hint="Off unless you allow it. It never receives your name or email."
              checked={ga}
              onChange={(v) => { setConsent(v ? "granted" : "denied"); setGa(v); }}
            />
          )}
          <Row
            id="pc-scene"
            label="Show the 3D scene on the home page"
            hint="The scene is loaded from Spline, a third party, which then sees your IP address. Turn this off and a still picture is shown instead, and Spline is never contacted."
            checked={prefs.scene}
            onChange={(v) => change({ scene: v })}
          />
        </div>
        <div className="space-y-2 text-xs font-light leading-relaxed text-muted-foreground">
          <p><strong className="font-medium text-foreground">Booking calendar.</strong> If a Cal.com calendar is used, it loads only after you press Load calendar.</p>
          <p><strong className="font-medium text-foreground">Spam protection.</strong> Cloudflare Turnstile runs on forms only. It is needed to protect them, so it has no switch.</p>
          <p>
            More in the <Link to="/privacy" onClick={() => setOpen(false)} className="underline underline-offset-4 hover:text-foreground">privacy policy</Link> and the{" "}
            <Link to="/cookies" onClick={() => setOpen(false)} className="underline underline-offset-4 hover:text-foreground">cookie notice</Link>.
          </p>
        </div>
        <div className="flex justify-end">
          <Button type="button" onClick={() => setOpen(false)}>Done</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
