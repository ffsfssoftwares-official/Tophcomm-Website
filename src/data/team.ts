import { CREDENTIALS } from "@/config";

// Role title is sample copy pending confirmation. See docs/CONTENT-TODO.md.
export interface TeamMember {
  slug: string;
  name: string;
  role: string;
  initials: string;
  credentials: readonly string[];
  bio: string;
  focus: string[];
  /** Photo URL, set from the console media library. */
  photo?: string;
}

export const TEAM: TeamMember[] = [
  {
    slug: "fritz-f-suarez",
    name: "Fritz F. Suarez",
    role: "Founder",
    initials: "FS",
    credentials: CREDENTIALS,
    bio: "Leads FS Softwares and Tophcomm Systems. Brings a background in telecom infrastructure services in the Philippines, combined with certifications across lean, project management, supply chain and information security disciplines.",
    focus: ["Programme delivery", "ERP architecture", "Information security", "Lean process improvement"],
  },
];
