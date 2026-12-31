// SAMPLE COPY: flagged for review in docs/CONTENT-TODO.md.

export interface Solution {
  slug: string;
  title: string;
  summary: string;
  challenges: string[];
  approach: string[];
  services: string[];
  products: string[];
  accent: "green" | "blue" | "orange";
}

export const SOLUTIONS: Solution[] = [
  {
    slug: "construction-architecture",
    title: "Construction & Architecture",
    summary:
      "Connect estimating, procurement, site materials, accounting and drawings so cost and progress are visible while projects are still running.",
    challenges: [
      "Cost overruns discovered after the fact",
      "Disconnected spreadsheets for procurement and inventory",
      "Uncontrolled drawing and contract revisions",
    ],
    approach: [
      "Adopt FS Softwares ERP as the single operating system for each project",
      "Define cost codes and approval paths before go-live",
      "Train site, office and finance teams on the same data",
    ],
    services: ["erp-implementation-integration", "project-program-management"],
    products: ["fs-erp", "fs-project-costing", "fs-procurement", "fs-document-control"],
    accent: "green",
  },
  {
    slug: "telecom-network",
    title: "Telecom & Network",
    summary:
      "Programme discipline and quality gates for multi-site infrastructure rollouts, with traceable records from planning to handover.",
    challenges: [
      "Rollout delays from unclear site readiness",
      "Inconsistent configuration across sites",
      "Heavy documentation burden at handover",
    ],
    approach: [
      "Standard templates and checklists for every site",
      "Milestone reporting with an agreed risk register",
      "Structured acceptance and as-built documentation",
    ],
    services: ["telecom-infrastructure-services", "network-deployment-optimization"],
    products: ["fs-inventory", "fs-reporting"],
    accent: "blue",
  },
  {
    slug: "enterprise-sme",
    title: "Enterprise & SME",
    summary:
      "Right-sized software and process improvement for growing organizations that need better control without enterprise-suite overhead.",
    challenges: [
      "Manual, error-prone back-office processes",
      "Tools that do not talk to each other",
      "Security and privacy obligations without a dedicated team",
    ],
    approach: [
      "Map the process before choosing tools",
      "Integrate rather than replace what already works",
      "Layer in practical security and privacy controls",
    ],
    services: ["enterprise-software-development", "cybersecurity-compliance-advisory"],
    products: ["fs-accounting", "fs-reporting"],
    accent: "orange",
  },
  {
    slug: "government-public-sector",
    title: "Government & Public Sector",
    summary:
      "Transparent, auditable systems and programme governance for public-sector infrastructure and digital initiatives.",
    challenges: [
      "Strict procurement and documentation requirements",
      "Need for audit trails and accountability",
      "Multi-agency coordination",
    ],
    approach: [
      "Governance-first programme structure",
      "Full audit trail on approvals and documents",
      "Security and privacy alignment from day one",
    ],
    services: ["project-program-management", "cybersecurity-compliance-advisory"],
    products: ["fs-document-control", "fs-procurement"],
    accent: "green",
  },
];

export const getSolution = (slug: string) => SOLUTIONS.find((s) => s.slug === slug);
