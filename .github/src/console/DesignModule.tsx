import { DesignSample } from "@/components/DesignSample";
import { DESIGNS } from "@/lib/design";
import { buildDefaultDesign } from "@/lib/design";
import { SPLINE_SCENE_URL } from "@/config";
import { useConsole } from "./ctx";
import { Card, Panel, SelectField, TextField, Toggle } from "./ui";

export function DesignModule() {
  const { draft, patch } = useConsole();
  const build = DESIGNS.find((d) => d.id === buildDefaultDesign());
  return (
    <Panel
      title="Design studio"
      lead="Choose the look of the whole site, then fine-tune how it behaves. Changes show in a draft preview first and reach visitors only when you publish."
    >
      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-medium text-foreground">Design concept</legend>
        <label className="flex cursor-pointer items-center gap-3 text-sm text-foreground">
          <input type="radio" name="concept" checked={draft.design.concept === ""} onChange={() => patch((d) => { d.design.concept = ""; })} className="h-4 w-4 accent-[hsl(var(--primary))]" />
          Use the built-in default ({build?.name})
        </label>
        <div className="grid gap-4 lg:grid-cols-2">
          {DESIGNS.map((c) => {
            const on = draft.design.concept === c.id;
            return (
              <label key={c.id} className={`glass-card block cursor-pointer space-y-3 p-4 ${on ? "!border-primary" : ""}`}>
                <span className="flex items-center gap-3">
                  <input type="radio" name="concept" checked={on} onChange={() => patch((d) => { d.design.concept = c.id; })} className="h-4 w-4 accent-[hsl(var(--primary))]" />
                  <span>
                    <span className="block text-base font-semibold text-foreground">{c.name}</span>
                    <span className="block text-xs font-light text-muted-foreground">{c.summary}</span>
                  </span>
                </span>
                <span className="grid grid-cols-2 gap-2">
                  <DesignSample id={c.id} theme="dark" />
                  <DesignSample id={c.id} theme="light" />
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <Card>
        <h2 className="text-base font-semibold text-foreground">Behaviour</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <SelectField
            label="Default theme"
            value={draft.design.defaultTheme}
            onChange={(v) => patch((d) => { d.design.defaultTheme = v; })}
            options={[{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }, { value: "system", label: "Match the visitor's device" }]}
            hint="A visitor who uses the theme toggle always keeps their own choice."
          />
          <SelectField
            label="Corners"
            value={draft.design.radius}
            onChange={(v) => patch((d) => { d.design.radius = v; })}
            options={[{ value: "concept", label: "As the concept designs them" }, { value: "sharp", label: "Sharp" }, { value: "soft", label: "Soft and round" }]}
          />
        </div>
        <Toggle label="Cursor glow on glass cards" checked={draft.design.glow} onChange={(v) => patch((d) => { d.design.glow = v; })} hint="Already off for people who prefer reduced motion and on touch screens." />
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-foreground">Home page 3D scene</h2>
        <TextField
          label="Spline scene link"
          value={draft.hero.splineUrl}
          onChange={(v) => patch((d) => { d.hero.splineUrl = v.trim(); })}
          placeholder={SPLINE_SCENE_URL}
          hint="Leave empty to keep the template scene. Use the public link ending in scene.splinecode."
        />
      </Card>

      <Card>
        <h2 className="text-base font-semibold text-foreground">Not editable here yet</h2>
        <p className="text-sm font-light text-muted-foreground">
          Typefaces, page layouts and new colour palettes need a code change. They are planned as further options for this module. Everything above takes effect without a rebuild.
        </p>
      </Card>
    </Panel>
  );
}
