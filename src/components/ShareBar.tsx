import { useState } from "react";
import { Link2 } from "lucide-react";
import { SITE } from "@/config";
import { abs } from "@/lib/seo";

/**
 * Plain share links (no scripts from social networks, nothing loaded until clicked). Each link carries its own tracking label,
 * so Console > Insights shows which network the visits came from.
 */
const NETWORKS: { id: string; label: string; href: (url: string, text: string) => string }[] = [
  { id: "linkedin", label: "LinkedIn", href: (u) => `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(u)}` },
  { id: "facebook", label: "Facebook", href: (u) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(u)}` },
  { id: "x", label: "X", href: (u, t) => `https://twitter.com/intent/tweet?url=${encodeURIComponent(u)}&text=${encodeURIComponent(t)}` },
  { id: "whatsapp", label: "WhatsApp", href: (u, t) => `https://wa.me/?text=${encodeURIComponent(`${t} ${u}`)}` },
  { id: "email", label: "Email", href: (u, t) => `mailto:?subject=${encodeURIComponent(t)}&body=${encodeURIComponent(u)}` },
];

const tagged = (path: string, source: string) => `${abs(path)}${abs(path).includes("?") ? "&" : "?"}utm_source=${source}&utm_medium=share`;

export function ShareBar({ path, title }: { path: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const text = `${title} | ${SITE.name}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(tagged(path, "copy-link"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      /* the other links still work */
    }
  };
  return (
    <nav aria-label="Share this page" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      <span className="text-muted-foreground">Share</span>
      {NETWORKS.map((n) => (
        <a key={n.id} href={n.href(tagged(path, n.id), text)} target="_blank" rel="noopener noreferrer" className="text-primary underline-offset-4 hover:underline">
          {n.label}
        </a>
      ))}
      <button type="button" onClick={() => void copy()} className="inline-flex items-center gap-1.5 text-primary underline-offset-4 hover:underline">
        <Link2 className="h-4 w-4" aria-hidden="true" /> {copied ? "Link copied" : "Copy link"}
      </button>
      <span role="status" aria-live="polite" className="sr-only">{copied ? "Link copied" : ""}</span>
    </nav>
  );
}
