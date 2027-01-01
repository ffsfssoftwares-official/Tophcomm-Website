import { useParams } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { CONTENT_FLAGS } from "@/config";
import { getProject } from "@/data/projects";
import { Seo } from "@/components/Seo";
import { PageHeader } from "@/components/PageHeader";
import { CtaBand } from "@/components/sections/CtaBand";
import { breadcrumbLd } from "@/lib/seo";
import NotFound from "@/pages/NotFound";

export default function ProjectDetail() {
  const { slug = "" } = useParams();
  const project = CONTENT_FLAGS.showCaseStudies ? getProject(slug) : undefined;
  if (!project) return <NotFound />;

  return (
    <>
      <Seo
        title={project.title}
        description={project.summary}
        path={`/projects/${project.slug}`}
        jsonLd={[
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Projects", path: "/projects" },
            { name: project.title, path: `/projects/${project.slug}` },
          ]),
        ]}
      />
      <PageHeader
        eyebrow={`${project.sector} · ${project.year}`}
        title={project.title}
        lead={project.summary}
        crumbs={[{ label: "Projects", to: "/projects" }, { label: project.title }]}
      />
      <section className="section-pad bg-background">
        <div className="container-x grid max-w-4xl gap-12">
          <div>
            <h2 className="mb-3 text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">Challenge</h2>
            <p className="text-lg font-light leading-relaxed text-foreground/90">{project.challenge}</p>
          </div>
          <div>
            <h2 className="mb-3 text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">Solution</h2>
            <p className="text-lg font-light leading-relaxed text-foreground/90">{project.solution}</p>
          </div>
          <div>
            <h2 className="mb-3 text-xs font-medium uppercase tracking-[0.22em] text-muted-foreground">Results</h2>
            <ul className="space-y-3">
              {project.results.map((r) => (
                <li key={r} className="flex items-start gap-3 text-base font-light text-foreground/90">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                  {r}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      <CtaBand />
    </>
  );
}
