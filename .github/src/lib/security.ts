import DOMPurify from "dompurify";

/**
 * Client-side security helpers.
 * Principle: never render untrusted HTML; sanitize anything that must be rendered as markup,
 * and validate every URL before it reaches an href.
 */

const ALLOWED_PROTOCOLS = new Set(["http:", "https:", "mailto:", "tel:"]);

/** Sanitize HTML with a strict allow-list (no scripts, no event handlers, no inline styles). */
export function sanitizeHtml(dirty: string): string {
  return DOMPurify.sanitize(dirty, {
    ALLOWED_TAGS: ["b", "strong", "i", "em", "u", "br", "p", "ul", "ol", "li", "a", "code", "span"],
    ALLOWED_ATTR: ["href", "title", "target", "rel"],
    ALLOW_DATA_ATTR: false,
    FORBID_ATTR: ["style", "onerror", "onclick", "onload"],
    RETURN_TRUSTED_TYPE: false,
  });
}

/** Strip control characters and normalize whitespace for plain-text fields before submission. */
export function sanitizeText(input: string, maxLength = 2000): string {
  return input
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/‮/g, "") // right-to-left override used in spoofing
    .trim()
    .slice(0, maxLength);
}

/** Returns the URL when its protocol is allow-listed, otherwise "#". */
export function safeUrl(url: string): string {
  try {
    const parsed = new URL(url, window.location.origin);
    return ALLOWED_PROTOCOLS.has(parsed.protocol) ? parsed.toString() : "#";
  } catch {
    return "#";
  }
}

export const externalLinkProps = {
  target: "_blank",
  rel: "noopener noreferrer",
} as const;

/** True when the page is embedded in another site (clickjacking defence-in-depth; edge header is authoritative). */
export function isFramed(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

/** Break out of a hostile frame. frame-ancestors 'none' at the edge is the primary control. */
export function enforceFrameBusting(): void {
  if (isFramed()) {
    try {
      if (window.top) window.top.location.href = window.self.location.href;
    } catch {
      document.documentElement.style.display = "none";
    }
  }
}
