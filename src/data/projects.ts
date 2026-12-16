// Case studies are intentionally empty until real, publishable engagements are supplied.
// Add entries here and set CONTENT_FLAGS.showCaseStudies = true in src/config.ts.

export interface CaseStudy {
  slug: string;
  title: string;
  client: string;
  sector: string;
  summary: string;
  challenge: string;
  solution: string;
  results: string[];
  year: number;
}

export const PROJECTS: CaseStudy[] = [];

export const getProject = (slug: string) => PROJECTS.find((p) => p.slug === slug);

/** How we run engagements: factual process content, safe to publish without client data. */
export const ENGAGEMENT_MODEL = [
  {
    step: "01",
    title: "Discover",
    text: "We map your operations, constraints, stakeholders and risks, and agree what success looks like in measurable terms.",
  },
  {
    step: "02",
    title: "Design",
    text: "We design the solution architecture, delivery plan and security controls, and review them with you before build starts.",
  },
  {
    step: "03",
    title: "Deploy",
    text: "We build, test and roll out in controlled stages with quality gates, training and documented handover.",
  },
  {
    step: "04",
    title: "Support",
    text: "We stay accountable after go-live with support, optimization and a continuous improvement cadence.",
  },
] as const;
