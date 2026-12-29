import { CREDENTIALS } from "@/config";
import { Reveal } from "@/components/Reveal";

export function CredentialsBand() {
  return (
    <section aria-labelledby="creds-title" className="border-y border-border bg-background py-14">
      <div className="container-x">
        <Reveal className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
          <div className="max-w-xl">
            <p className="eyebrow mb-3">Credentials</p>
            <h2 id="creds-title" className="text-2xl font-semibold tracking-tight text-foreground md:text-3xl">
              Led by certified practitioners across delivery, quality and security.
            </h2>
          </div>
          <ul className="flex flex-wrap gap-3" aria-label="Founder certifications">
            {CREDENTIALS.map((c) => (
              <li key={c} className="rounded-lg border border-border bg-muted/50 px-4 py-2.5 text-sm font-semibold tracking-wide text-foreground">
                {c}
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}
