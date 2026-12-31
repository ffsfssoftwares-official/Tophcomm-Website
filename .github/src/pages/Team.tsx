import { TEAM } from "@/data/team";
import { Seo } from "@/components/Seo";
import { PageHeader } from "@/components/PageHeader";
import { Reveal } from "@/components/Reveal";
import { CtaBand } from "@/components/sections/CtaBand";
import { Badge } from "@/components/ui/form-controls";
import { breadcrumbLd } from "@/lib/seo";
import { SITE } from "@/config";

export default function Team() {
  return (
    <>
      <Seo
        title="Team"
        description="Meet the leadership behind Tophcomm Systems and FS Softwares, and the credentials that guide how we deliver."
        path="/team"
        jsonLd={[
          breadcrumbLd([{ name: "Home", path: "/" }, { name: "Team", path: "/team" }]),
          ...TEAM.map((m) => ({
            "@context": "https://schema.org",
            "@type": "Person",
            name: m.name,
            jobTitle: m.role,
            worksFor: { "@type": "Organization", name: SITE.name },
            hasCredential: m.credentials.map((c) => ({ "@type": "EducationalOccupationalCredential", name: c })),
          })),
        ]}
      />
      <PageHeader
        eyebrow="Team"
        title={
          <>
            The people <span className="text-primary">behind the work.</span>
          </>
        }
        lead="Practitioners who have delivered in the field and hold the credentials to prove their method."
        crumbs={[{ label: "Team" }]}
      />

      <section className="section-pad bg-background" aria-label="Leadership">
        <div className="container-x">
          <ul className="grid gap-6 md:grid-cols-2">
            {TEAM.map((m) => (
              <Reveal as="li" key={m.slug}>
                <article className="glass-card flex h-full flex-col gap-6 p-8">
                  <div className="flex items-center gap-5">
                    {m.photo ? (
                      <img
                        src={m.photo}
                        alt={`Photo of ${m.name}`}
                        width={80}
                        height={80}
                        loading="lazy"
                        decoding="async"
                        className="h-20 w-20 shrink-0 rounded-full border border-primary/40 object-cover"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border border-primary/40 bg-gradient-to-br from-primary/20 to-brand-blue/20 text-2xl font-bold tracking-tight text-foreground"
                      >
                        {m.initials}
                      </span>
                    )}
                    <div>
                      <h2 className="text-xl font-semibold text-foreground">{m.name}</h2>
                      <p className="text-sm font-light text-muted-foreground">{m.role}</p>
                    </div>
                  </div>
                  <p className="text-sm font-light leading-relaxed text-foreground/85">{m.bio}</p>
                  {m.credentials.length > 0 && (
                  <div>
                    <h3 className="mb-3 text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">Credentials</h3>
                    <ul className="flex flex-wrap gap-2">
                      {m.credentials.map((c) => (
                        <li key={c}>
                          <Badge tone="green">{c}</Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                  )}
                  {m.focus.length > 0 && (
                  <div>
                    <h3 className="mb-3 text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">Focus areas</h3>
                    <ul className="flex flex-wrap gap-2">
                      {m.focus.map((f) => (
                        <li key={f}>
                          <Badge>{f}</Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                  )}
                </article>
              </Reveal>
            ))}
          </ul>
        </div>
      </section>
      <CtaBand title="Want to work with us?" text="Tell us about your project or ask about opportunities to collaborate." />
    </>
  );
}
