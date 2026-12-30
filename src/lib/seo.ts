import { SITE } from "@/config";
import type { Service } from "@/data/services";
import type { Product } from "@/data/products";
import type { Insight } from "@/data/insights";

export const abs = (path: string) => `${SITE.url}${path === "/" ? "" : path}`;

export const organizationLd = () => ({
  "@context": "https://schema.org",
  "@type": "Organization",
  name: SITE.name,
  legalName: SITE.legalName,
  alternateName: SITE.division,
  url: SITE.url,
  logo: `${SITE.url}/icons/icon-512.png`,
  slogan: SITE.tagline,
  email: SITE.emails.hello,
  ...(SITE.phone ? { telephone: SITE.phone } : {}),
  ...(SITE.socials.length ? { sameAs: SITE.socials.map((s) => s.href) } : {}),
  areaServed: "Worldwide",
  ...(SITE.knowsAbout.length ? { knowsAbout: SITE.knowsAbout } : {}),
  address: { "@type": "PostalAddress", addressCountry: "PH", ...(SITE.address ? { streetAddress: SITE.address } : {}) },
  department: {
    "@type": "Organization",
    name: SITE.division,
    description: "Software and products division",
  },
});

export const websiteLd = () => ({
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: SITE.name,
  url: SITE.url,
});

export const breadcrumbLd = (items: { name: string; path: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map((it, i) => ({
    "@type": "ListItem",
    position: i + 1,
    name: it.name,
    item: abs(it.path),
  })),
});

export const serviceLd = (s: Service) => ({
  "@context": "https://schema.org",
  "@type": "Service",
  name: s.title,
  description: s.summary,
  provider: { "@type": "Organization", name: SITE.name, url: SITE.url },
  areaServed: "Worldwide",
  url: abs(`/services/${s.slug}`),
});

export const productLd = (p: Product) => ({
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: p.name,
  description: p.summary,
  applicationCategory: "BusinessApplication",
  operatingSystem: p.deployment.includes("Windows installer") ? "Windows" : "Web",
  publisher: { "@type": "Organization", name: SITE.division },
  url: abs(`/products/${p.slug}`),
});

export const faqLd = (faqs: { q: string; a: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
});

export const articleLd = (i: Insight) => ({
  "@context": "https://schema.org",
  "@type": "Article",
  headline: i.title,
  description: i.excerpt,
  datePublished: i.date,
  author: { "@type": "Organization", name: SITE.name },
  publisher: { "@type": "Organization", name: SITE.name, logo: { "@type": "ImageObject", url: `${SITE.url}/icons/icon-512.png` } },
  mainEntityOfPage: abs(`/insights/${i.slug}`),
});
