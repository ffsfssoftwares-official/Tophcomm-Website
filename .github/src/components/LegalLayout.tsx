import type { ReactNode } from "react";
import { Seo } from "@/components/Seo";
import { PageHeader } from "@/components/PageHeader";
import { breadcrumbLd } from "@/lib/seo";

interface LegalLayoutProps {
  title: string;
  path: string;
  description: string;
  updated: string;
  children: ReactNode;
}

export function LegalLayout({ title, path, description, updated, children }: LegalLayoutProps) {
  return (
    <>
      <Seo title={title} description={description} path={path} jsonLd={[breadcrumbLd([{ name: "Home", path: "/" }, { name: title, path }])]} />
      <PageHeader eyebrow="Legal" title={title} lead={`Last updated: ${updated}`} crumbs={[{ label: title }]} />
      <section className="section-pad bg-background">
        <div className="container-x">
          <div className="prose-site mx-auto max-w-3xl">{children}</div>
          <p className="mx-auto mt-12 max-w-3xl rounded-lg border border-border bg-muted/40 p-4 text-xs font-light leading-relaxed text-muted-foreground">
            This page is provided for transparency and is a working policy for this website. It is not legal advice. Have your legal counsel review and confirm it before public launch.
          </p>
        </div>
      </section>
    </>
  );
}
