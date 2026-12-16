// SAMPLE COPY: flagged for review in docs/CONTENT-TODO.md. Replace with approved product descriptions.

export type Deployment = "Cloud" | "Local" | "Hybrid" | "Windows installer";
export type ProductCategory = "ERP Suite" | "Finance" | "Operations" | "Documents" | "Analytics";
export type Industry = "Construction" | "Architecture" | "Telecom" | "Enterprise";

export interface Product {
  slug: string;
  name: string;
  tagline: string;
  summary: string;
  category: ProductCategory;
  industries: Industry[];
  deployment: Deployment[];
  features: string[];
  flagship?: boolean;
  status: string;
  icon: "building" | "calculator" | "cart" | "boxes" | "wallet" | "folder" | "chart";
}

export const PRODUCTS: Product[] = [
  {
    slug: "fs-erp",
    name: "FS Softwares ERP",
    tagline: "Construction & Architectural Management ERP.",
    summary:
      "A unified desktop-first ERP for construction and architectural firms: project costing, procurement, inventory, accounting, document control and reporting in one secure system.",
    category: "ERP Suite",
    industries: ["Construction", "Architecture"],
    deployment: ["Windows installer", "Local", "Hybrid"],
    features: [
      "Project costing with budget-versus-actual tracking",
      "Procurement from request to purchase order and receiving",
      "Inventory and materials control by site and project",
      "Integrated accounting and financial statements",
      "Document control with revision history",
      "Role-based access and audit trail",
    ],
    flagship: true,
    status: "Early access",
    icon: "building",
  },
  {
    slug: "fs-project-costing",
    name: "Project Costing",
    tagline: "Know where every peso goes.",
    summary:
      "Budget baselines, cost codes, commitments and actuals per project, with variance visibility before it becomes a problem.",
    category: "Operations",
    industries: ["Construction", "Architecture", "Telecom"],
    deployment: ["Windows installer", "Local", "Hybrid"],
    features: ["Cost code structure", "Budget baselines and revisions", "Commitment tracking", "Variance alerts"],
    status: "Module of FS ERP",
    icon: "calculator",
  },
  {
    slug: "fs-procurement",
    name: "Procurement",
    tagline: "From request to receiving, controlled.",
    summary:
      "Purchase requests, approvals, supplier quotations, purchase orders and goods receiving with clear approval trails.",
    category: "Operations",
    industries: ["Construction", "Telecom", "Enterprise"],
    deployment: ["Windows installer", "Local", "Hybrid"],
    features: ["Approval workflows", "Supplier management", "Purchase orders", "Three-way matching"],
    status: "Module of FS ERP",
    icon: "cart",
  },
  {
    slug: "fs-inventory",
    name: "Inventory",
    tagline: "Materials, tools and stock by site.",
    summary:
      "Track materials and equipment across warehouses and project sites with movements, adjustments and reorder visibility.",
    category: "Operations",
    industries: ["Construction", "Telecom", "Enterprise"],
    deployment: ["Windows installer", "Local", "Hybrid"],
    features: ["Multi-location stock", "Issue and return tracking", "Stock adjustments", "Reorder levels"],
    status: "Module of FS ERP",
    icon: "boxes",
  },
  {
    slug: "fs-accounting",
    name: "Accounting",
    tagline: "Books that follow the project.",
    summary:
      "General ledger, payables, receivables and financial statements integrated with project cost and procurement data.",
    category: "Finance",
    industries: ["Construction", "Architecture", "Enterprise"],
    deployment: ["Windows installer", "Local", "Hybrid"],
    features: ["General ledger", "Accounts payable and receivable", "Financial statements", "Period close controls"],
    status: "Module of FS ERP",
    icon: "wallet",
  },
  {
    slug: "fs-document-control",
    name: "Document Control",
    tagline: "The right revision, every time.",
    summary:
      "Drawings, contracts and submittals with versioning, approvals and a complete audit trail.",
    category: "Documents",
    industries: ["Construction", "Architecture", "Telecom"],
    deployment: ["Windows installer", "Local", "Hybrid"],
    features: ["Revision history", "Approval routing", "Access permissions", "Audit trail"],
    status: "Module of FS ERP",
    icon: "folder",
  },
  {
    slug: "fs-reporting",
    name: "Reporting",
    tagline: "Decisions backed by live numbers.",
    summary:
      "Management dashboards and printable reports covering cost, progress, procurement and finance across all projects.",
    category: "Analytics",
    industries: ["Construction", "Architecture", "Telecom", "Enterprise"],
    deployment: ["Windows installer", "Local", "Hybrid", "Cloud"],
    features: ["Executive dashboards", "Project and portfolio reports", "Export to PDF and spreadsheet", "Scheduled report packs"],
    status: "Module of FS ERP",
    icon: "chart",
  },
];

export const PRODUCT_CATEGORIES: ProductCategory[] = ["ERP Suite", "Finance", "Operations", "Documents", "Analytics"];
export const PRODUCT_INDUSTRIES: Industry[] = ["Construction", "Architecture", "Telecom", "Enterprise"];
export const PRODUCT_DEPLOYMENTS: Deployment[] = ["Windows installer", "Local", "Hybrid", "Cloud"];

export const getProduct = (slug: string) => PRODUCTS.find((p) => p.slug === slug);
