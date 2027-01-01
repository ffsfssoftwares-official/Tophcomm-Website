/**
 * Download catalogue. Installers are produced by .github/workflows/desktop-release.yml and attached to GitHub Releases.
 * After each release, paste the SHA-256 values printed by the workflow into `sha256` (see docs/RELEASE-CHECKLIST.md).
 * An item with `available: false` renders as "Coming soon" and never links anywhere.
 */

export interface DownloadItem {
  id: string;
  title: string;
  description: string;
  kind: "installer" | "document";
  edition?: "web" | "standalone";
  fileName: string;
  /** e.g. https://github.com/<owner>/tophcomm-systems/releases/download/v1.0.0/<file> */
  url: string;
  sha256: string;
  size: string;
  available: boolean;
  requirements: string[];
}

export const RELEASE_VERSION = "1.0.0";

export const DOWNLOADS: DownloadItem[] = [
  {
    id: "win-web-exe",
    title: "Windows installer, Web-based",
    description:
      "Desktop app that opens the live Tophcomm Systems site in a hardened window. Always up to date. Shows an offline page and reconnects by itself when the internet returns.",
    kind: "installer",
    edition: "web",
    fileName: `Tophcomm-Systems-Web-Setup-${RELEASE_VERSION}.exe`,
    url: "",
    sha256: "",
    size: "~80 MB",
    available: false,
    requirements: ["Windows 10 or later, 64-bit", "Internet connection", "No administrator rights needed"],
  },
  {
    id: "win-web-msi",
    title: "Windows MSI, Web-based",
    description: "Same web-based edition packaged as an MSI for managed deployment through Group Policy or Intune.",
    kind: "installer",
    edition: "web",
    fileName: `Tophcomm-Systems-x64.msi`,
    url: "",
    sha256: "",
    size: "~6 MB",
    available: false,
    requirements: ["Windows 10 (1809) or later, 64-bit", "Microsoft Edge WebView2", "Internet connection"],
  },
  {
    id: "win-standalone-exe",
    title: "Windows installer, Standalone",
    description: "Bundles the full site for offline use. Ideal for site offices and low-connectivity environments. Updates arrive as new versions.",
    kind: "installer",
    edition: "standalone",
    fileName: `Tophcomm-Systems-Standalone-Setup-${RELEASE_VERSION}.exe`,
    url: "",
    sha256: "",
    size: "~82 MB",
    available: false,
    requirements: ["Windows 10 or later, 64-bit", "No administrator rights needed"],
  },
  {
    id: "win-standalone-msi",
    title: "Windows MSI, Standalone",
    description: "Standalone offline edition packaged as an MSI for managed deployment.",
    kind: "installer",
    edition: "standalone",
    fileName: `Tophcomm-Systems-Standalone-x64.msi`,
    url: "",
    sha256: "",
    size: "~11 MB",
    available: false,
    requirements: ["Windows 10 (1809) or later, 64-bit", "Microsoft Edge WebView2"],
  },
];
