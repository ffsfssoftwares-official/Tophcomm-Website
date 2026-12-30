import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Clock } from "lucide-react";
import { INSIGHTS, getInsight } from "@/data/insights";
import { Seo } from "@/components/Seo";
import { ShareBar } from "@/components/ShareBar";
import { PageHeader } from "@/components/PageHeader";
import { InsightCard } from "@/components/cards/InsightCard";
import { CtaBand } from "@/components/sections/CtaBand";
import { Badge } from "@/components/ui/form-controls";
import { articleLd, breadcrumbLd } from "@/lib/seo";
import { formatDate } from "@/lib/utils";
import NotFound from "@/pages/NotFound";

export default function InsightDetail() {
  const { slug = "" } = useParams();
  const post = getInsight(slug);
  if (!post) return <NotFound />;

  const more = INSIGHTS.filter((i) => i.slug !== post.slug).slice(0, 2);

  return (
    <>
      <Seo
        title={post.title}
        description={post.excerpt}
        path={`/insights/${post.slug}`}
        type="article"
        jsonLd={[
          articleLd(post),
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Insights", path: "/insights" },
            { name: post.title, path: `/insights/${post.slug}` },
          ]),
        ]}
      />
      <PageHeader
        eyebrow="Insight"
        title={post.title}
        crumbs={[{ label: "Insights", to: "/insights" }, { label: post.title }]}
      >
        <div className="flex flex-wrap items-center gap-3 text-sm font-light text-muted-foreground">
          {post.tags.map((t) => (
            <Badge key={t}>{t}</Badge>
          ))}
          <time dateTime={post.date}>{formatDate(post.date)}</time>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {post.readMinutes} min read
          </span>
        </div>
      </PageHeader>

      <article className="section-pad bg-background">
        <div className="container-x">
          <div className="prose-site mx-auto max-w-3xl">
            <p className="lead">{post.excerpt}</p>
            {post.sections.map((s, i) => (
              <section key={i}>
                {s.heading && <h2>{s.heading}</h2>}
                {s.paragraphs.map((p, j) => (
                  <p key={j}>{p}</p>
                ))}
              </section>
            ))}
          </div>
          <div className="mx-auto mt-14 max-w-3xl space-y-5 border-t border-border pt-8">
            <ShareBar path={`/insights/${post.slug}`} title={post.title} />
            <Link to="/insights" className="inline-flex items-center gap-2 text-sm font-medium uppercase tracking-widest text-primary">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All insights
            </Link>
          </div>
        </div>
      </article>

      <section className="section-pad border-t border-border bg-hero-bg" aria-label="More insights">
        <div className="container-x">
          <p className="eyebrow mb-6">Keep reading</p>
          <ul className="grid gap-5 md:grid-cols-2">
            {more.map((i) => (
              <li key={i.slug}>
                <InsightCard insight={i} />
              </li>
            ))}
          </ul>
        </div>
      </section>
      <CtaBand />
    </>
  );
}
