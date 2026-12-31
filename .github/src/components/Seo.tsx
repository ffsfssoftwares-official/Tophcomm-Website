import { Helmet } from "react-helmet-async";
import { SITE } from "@/config";
import { abs } from "@/lib/seo";

interface SeoProps {
  title?: string;
  description?: string;
  path?: string;
  image?: string;
  type?: "website" | "article";
  noindex?: boolean;
  jsonLd?: object[];
}

export function Seo({
  title,
  description = SITE.description,
  path = "/",
  image = "/og/og-default.jpg",
  type = "website",
  noindex: noindexProp = false,
  jsonLd = [],
}: SeoProps) {
  // Until the site is deliberately switched live (VITE_SITE_LIVE=true) every page asks search engines not to index it.
  const noindex = noindexProp || import.meta.env.VITE_SITE_LIVE !== "true";
  const fullTitle = title ? `${title} | ${SITE.name}` : `${SITE.name} | ${SITE.division}: ${SITE.tagline}`;
  const url = abs(path);
  const img = image.startsWith("http") ? image : `${SITE.url}${image}`;

  return (
    <Helmet>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={url} />
      {noindex ? <meta name="robots" content="noindex, nofollow" /> : <meta name="robots" content="index, follow, max-image-preview:large" />}
      <meta property="og:type" content={type} />
      <meta property="og:site_name" content={SITE.name} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={url} />
      <meta property="og:image" content={img} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={img} />
      {jsonLd.map((ld, i) => (
        <script key={i} type="application/ld+json">
          {JSON.stringify(ld)}
        </script>
      ))}
    </Helmet>
  );
}
