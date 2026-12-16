// SAMPLE COPY: flagged for review in docs/CONTENT-TODO.md. Replace with approved service descriptions.

export type ServiceCategory = "Telecom" | "Software" | "Advisory";

export interface Service {
  slug: string;
  title: string;
  tagline: string;
  summary: string;
  icon: "radio" | "network" | "code" | "layers" | "shield" | "kanban";
  category: ServiceCategory;
  deliverables: string[];
  outcomes: string[];
  faqs: { q: string; a: string }[];
  relatedProducts: string[];
}

export const SERVICES: Service[] = [
  {
    slug: "telecom-infrastructure-services",
    title: "Telecom Infrastructure Services",
    tagline: "Sites, towers and civil-to-commissioning delivery.",
    summary:
      "End-to-end delivery support for telecom infrastructure rollouts: planning, civil and installation works coordination, quality control and handover documentation.",
    icon: "radio",
    category: "Telecom",
    deliverables: [
      "Rollout planning and site readiness tracking",
      "Installation and works coordination with quality checkpoints",
      "Commissioning support and acceptance documentation",
      "Handover packs with as-built records",
    ],
    outcomes: [
      "Predictable rollout schedules with visible risks",
      "Fewer rework cycles through early quality gates",
      "Clean, auditable handover records",
    ],
    faqs: [
      {
        q: "Do you work alongside existing contractors?",
        a: "Yes. We can act as the coordinating layer, aligning your contractors, schedules and quality gates under one reporting structure.",
      },
      {
        q: "How do you report progress?",
        a: "Each engagement has a defined reporting rhythm, with milestone dashboards and a risk register agreed during discovery.",
      },
    ],
    relatedProducts: ["fs-erp", "fs-project-costing"],
  },
  {
    slug: "network-deployment-optimization",
    title: "Network Deployment & Optimization",
    tagline: "Deploy once, tune continuously.",
    summary:
      "Structured network deployment and post-launch optimization, from configuration baselines to performance review cycles.",
    icon: "network",
    category: "Telecom",
    deliverables: [
      "Deployment plans and configuration baselines",
      "Integration testing and acceptance criteria",
      "Performance review cycles and tuning recommendations",
      "Operational runbooks for support teams",
    ],
    outcomes: [
      "Consistent configurations across sites",
      "Faster fault isolation with documented baselines",
      "Continuous improvement backed by data",
    ],
    faqs: [
      {
        q: "Can you support multi-site programmes?",
        a: "Yes. We standardize templates and checklists so every site is delivered and documented the same way.",
      },
    ],
    relatedProducts: ["fs-reporting"],
  },
  {
    slug: "enterprise-software-development",
    title: "Enterprise Software Development",
    tagline: "Secure, maintainable systems built around your operations.",
    summary:
      "Custom enterprise applications designed with security, maintainability and operational fit as first-class requirements.",
    icon: "code",
    category: "Software",
    deliverables: [
      "Requirements discovery and solution architecture",
      "Web, desktop and hybrid application development",
      "Automated testing and CI/CD pipelines",
      "Documentation, training and managed handover",
    ],
    outcomes: [
      "Software that matches how your teams actually work",
      "Security built in from the first sprint",
      "Systems your own team can maintain",
    ],
    faqs: [
      {
        q: "Do you build desktop applications?",
        a: "Yes. Desktop, web and hybrid delivery are all supported, including Windows installers with signed updates.",
      },
      {
        q: "Who owns the source code?",
        a: "Ownership terms are agreed in the engagement contract before work begins.",
      },
    ],
    relatedProducts: ["fs-erp"],
  },
  {
    slug: "erp-implementation-integration",
    title: "ERP Implementation & Integration",
    tagline: "From process mapping to go-live and beyond.",
    summary:
      "Implementation of the FS Softwares ERP and integration with your existing accounting, procurement and project tools.",
    icon: "layers",
    category: "Software",
    deliverables: [
      "Process mapping and data migration planning",
      "Configuration, role design and access controls",
      "Integration with existing systems",
      "User training and post-go-live support",
    ],
    outcomes: [
      "One source of truth for cost, procurement and documents",
      "Role-based access aligned to your org chart",
      "Smooth adoption through structured training",
    ],
    faqs: [
      {
        q: "Can the ERP run offline or on local servers?",
        a: "The FS Softwares ERP is designed for local, hybrid and cloud-assisted deployment so projects with limited connectivity are supported.",
      },
    ],
    relatedProducts: ["fs-erp", "fs-accounting", "fs-procurement"],
  },
  {
    slug: "cybersecurity-compliance-advisory",
    title: "Cybersecurity & Compliance Advisory",
    tagline: "Practical security governance without the theatre.",
    summary:
      "Security assessments, policy design and compliance readiness aligned to recognized frameworks and applicable privacy law.",
    icon: "shield",
    category: "Advisory",
    deliverables: [
      "Security posture assessment and gap analysis",
      "Policy, procedure and access-control design",
      "Data privacy readiness (Philippine Data Privacy Act, GDPR-aligned)",
      "Security awareness and incident-response planning",
    ],
    outcomes: [
      "Clear priorities instead of a wall of findings",
      "Defensible, documented controls",
      "Faster, calmer incident response",
    ],
    faqs: [
      {
        q: "Is this a certification service?",
        a: "No. We prepare you for audits and certifications; certification bodies issue the certificates.",
      },
    ],
    relatedProducts: ["fs-document-control"],
  },
  {
    slug: "project-program-management",
    title: "Project & Program Management",
    tagline: "Delivery discipline for complex, multi-party work.",
    summary:
      "Governance, scheduling, cost control and risk management for infrastructure and software programmes, using proven lean and project management methods.",
    icon: "kanban",
    category: "Advisory",
    deliverables: [
      "Programme governance and reporting structure",
      "Integrated schedule, budget and risk control",
      "Lean process improvement and waste reduction",
      "Stakeholder communication cadence",
    ],
    outcomes: [
      "Fewer surprises, earlier escalation",
      "Cost and schedule visibility in one place",
      "Repeatable delivery playbooks",
    ],
    faqs: [
      {
        q: "Which methods do you use?",
        a: "We combine PMP-aligned governance with lean and Six Sigma tools, adapting to the size and risk of each engagement.",
      },
    ],
    relatedProducts: ["fs-project-costing", "fs-reporting"],
  },
];

export const getService = (slug: string) => SERVICES.find((s) => s.slug === slug);
