// SAMPLE EDITORIAL: starter posts flagged in docs/CONTENT-TODO.md. Review, edit or replace before launch.

export interface InsightSection {
  heading?: string;
  paragraphs: string[];
}

export interface Insight {
  slug: string;
  title: string;
  excerpt: string;
  date: string;
  readMinutes: number;
  tags: string[];
  sections: InsightSection[];
}

export const INSIGHTS: Insight[] = [
  {
    slug: "choosing-an-erp-for-construction",
    title: "Choosing an ERP for construction: seven questions to ask first",
    excerpt:
      "Construction ERPs fail when they are chosen for features instead of fit. These questions help you test fit before you commit.",
    date: "2026-12-10",
    readMinutes: 5,
    tags: ["ERP", "Construction"],
    sections: [
      {
        paragraphs: [
          "Construction businesses run on moving parts: bids, subcontractors, materials, site conditions and cash timing. An ERP that models a factory or a retail chain will fight you at every step. Start by testing fit against how your projects actually run.",
        ],
      },
      {
        heading: "1. Is cost organized by project and cost code?",
        paragraphs: [
          "If budgets, commitments and actuals cannot be viewed per project and per cost code, you will still be reconciling spreadsheets at month-end. Ask to see a variance report on a live sample project.",
        ],
      },
      {
        heading: "2. How does procurement connect to the ledger?",
        paragraphs: [
          "A purchase order should become a commitment, a receipt should become stock or cost, and a supplier bill should match both. Anything less leaves gaps where overruns hide.",
        ],
      },
      {
        heading: "3. What happens when the site connection drops?",
        paragraphs: [
          "Many project locations have limited connectivity. Ask whether the system works on a local network or offline, and how data synchronizes afterward.",
        ],
      },
      {
        heading: "4. Who can see and change what?",
        paragraphs: [
          "Look for role-based access, approval limits and a complete audit trail. These are not extras; they are how you protect margins and prove accountability.",
        ],
      },
      {
        heading: "5. How are drawings and contracts controlled?",
        paragraphs: [
          "Revision control prevents building from outdated drawings. Check that documents carry version history and approval status.",
        ],
      },
      {
        heading: "6. What does implementation really involve?",
        paragraphs: [
          "Data migration, cost code design and training decide adoption. Ask for the implementation plan, not just the license quote.",
        ],
      },
      {
        heading: "7. Who supports you after go-live?",
        paragraphs: [
          "The first quarter after launch is where habits form. Confirm support channels, response expectations and how improvements are requested.",
        ],
      },
    ],
  },
  {
    slug: "why-static-first-is-a-security-advantage",
    title: "Why a static-first website is a security advantage",
    excerpt:
      "Fewer moving parts means fewer ways in. Here is how a static architecture, an edge layer and a hardened form pipeline reduce risk.",
    date: "2026-12-12",
    readMinutes: 4,
    tags: ["Security", "Web"],
    sections: [
      {
        paragraphs: [
          "Most website compromises exploit server software, plugins and databases. A static-first site removes those layers: there is no application server to patch and no database to leak.",
        ],
      },
      {
        heading: "Move trust to the edge",
        paragraphs: [
          "Placing a reverse proxy in front of static hosting lets you add transport security, security headers, bot protection and rate limiting without running servers of your own.",
        ],
      },
      {
        heading: "Treat forms as the only dynamic surface",
        paragraphs: [
          "Forms are where visitors send data. Validate on the client and again on the server, verify human traffic with a challenge, limit request size and rate, and never log personal data unnecessarily.",
        ],
      },
      {
        heading: "Secure the supply chain",
        paragraphs: [
          "Pin dependencies, scan them, protect your repository with branch rules and two-factor authentication, and keep secrets out of source control entirely.",
        ],
      },
    ],
  },
  {
    slug: "telecom-rollout-readiness-checklist",
    title: "A practical readiness checklist for multi-site telecom rollouts",
    excerpt:
      "Most rollout delays are decided before the first crew arrives. Use this checklist to find them early.",
    date: "2026-12-14",
    readMinutes: 4,
    tags: ["Telecom", "Programme management"],
    sections: [
      {
        paragraphs: [
          "Schedule slippage in multi-site rollouts is rarely caused by installation itself. It comes from missing permissions, unclear scope, late materials and inconsistent documentation. A short readiness review at each site catches most of it.",
        ],
      },
      {
        heading: "Site and access",
        paragraphs: [
          "Confirm site access, permits, safety requirements and contact points for every location before mobilizing a crew.",
        ],
      },
      {
        heading: "Materials and tools",
        paragraphs: [
          "Reconcile bill of materials against stock and deliveries, and verify that test equipment is calibrated and available.",
        ],
      },
      {
        heading: "Scope and standards",
        paragraphs: [
          "Distribute the same installation standards and acceptance criteria to every crew, and agree what evidence is required to close each task.",
        ],
      },
      {
        heading: "Records and handover",
        paragraphs: [
          "Decide the handover pack format up front. Collecting photos, test results and as-built notes as work happens is far cheaper than reconstructing them later.",
        ],
      },
    ],
  },
];

export const getInsight = (slug: string) => INSIGHTS.find((i) => i.slug === slug);
