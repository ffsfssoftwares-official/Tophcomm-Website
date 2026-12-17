import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import path from "node:path";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { DESIGN_IDS, DEFAULT_DESIGN, THEME_COLORS, isDesignId } from "./src/lib/design-ids";

/**
 * Strict CSP fallback (meta). Injected at BUILD time only so the Vite dev
 * server (HMR, inline refresh preamble) keeps working.
 * The authoritative header set lives in Cloudflare (see docs/cloudflare-headers.md),
 * which also enforces frame-ancestors (not supported in meta CSP).
 */
// The one inline script: sets the saved theme before first paint (no flash, no extra render-blocking request).
// It is allowed by hash, never by 'unsafe-inline'. Header-level CSP at Cloudflare must carry the same hash
// (see docs/cloudflare-headers.md; the build writes dist/csp-hash.txt).
const THEME_INIT = fs
  .readFileSync(path.resolve(__dirname, "src/lib/theme-init.js"), "utf8")
  .replace("__DESIGN_IDS__", JSON.stringify(DESIGN_IDS))
  .replace("__DESIGN_COLORS__", JSON.stringify(THEME_COLORS))
  .trim();
const THEME_INIT_HASH = `'sha256-${createHash("sha256").update(THEME_INIT).digest("base64")}'`;

const CSP = [
  "default-src 'self'",
  `script-src 'self' ${THEME_INIT_HASH} 'wasm-unsafe-eval' https://challenges.cloudflare.com https://static.cloudflareinsights.com https://www.googletagmanager.com`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://*.spline.design https://forms.tophcomm.systems https://cloudflareinsights.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com",
  "frame-src https://challenges.cloudflare.com https://cal.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "upgrade-insecure-requests",
].join("; ");

function injectCsp(): Plugin {
  return {
    name: "tophcomm-inject-csp",
    apply: "build",
    transformIndexHtml(html) {
      return html.replace(
        "<!--CSP-->",
        `<meta http-equiv="Content-Security-Policy" content="${CSP}" />`,
      );
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "csp-hash.txt", source: `${THEME_INIT_HASH}\n` });
    },
  };
}

// Not live yet (VITE_SITE_LIVE unset) = noindex in the static shell too, for crawlers that do not run JavaScript.
// Marked data-rh so the per-page tag set by <Seo> replaces it in the browser.
const SITE_LIVE = process.env.VITE_SITE_LIVE === "true";
function robotsShell(): Plugin {
  return {
    name: "tophcomm-robots-shell",
    transformIndexHtml(html) {
      return html.replace("<!--ROBOTS-->", SITE_LIVE ? "" : '<meta data-rh="true" name="robots" content="noindex, nofollow" />');
    },
  };
}

// Design concept: VITE_DESIGN is the final choice (default facet). Before go-live the design lab is on, so visitors with the
// link can switch concepts; once VITE_SITE_LIVE=true the lab is off and the design is fixed, unless VITE_DESIGN_LAB=true.
const DESIGN_ENV = process.env.VITE_DESIGN || DEFAULT_DESIGN;
if (!isDesignId(DESIGN_ENV)) {
  throw new Error(`VITE_DESIGN="${DESIGN_ENV}" is not a design. Use one of: ${DESIGN_IDS.join(", ")}`);
}
const DESIGN_LAB = !(process.env.VITE_SITE_LIVE === "true") || process.env.VITE_DESIGN_LAB === "true";

function inlineThemeInit(): Plugin {
  return {
    name: "tophcomm-inline-theme-init",
    transformIndexHtml(html) {
      const tag = '<html lang="en" data-theme="dark">';
      if (!html.includes(tag)) throw new Error("index.html <html> tag changed; update the design plugin");
      return html
        .replace(tag, `<html lang="en" data-theme="dark" data-design="${DESIGN_ENV}" data-design-default="${DESIGN_ENV}" data-design-lab="${DESIGN_LAB ? "1" : "0"}">`)
        .replace("<!--THEME-INIT-->", `<script>${THEME_INIT}</script>`);
    },
  };
}

export default defineConfig({
  base: "/",
  plugins: [
    react(),
    injectCsp(),
    inlineThemeInit(),
    robotsShell(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "auto",
      includeAssets: ["favicon.ico"],
      manifest: {
        name: "Tophcomm Systems | FS Softwares",
        short_name: "Tophcomm",
        description:
          "Telecom infrastructure services and enterprise software. Integrated innovation. Smart solutions.",
        theme_color: "#050507",
        background_color: "#050507",
        display: "standalone",
        start_url: "/",
        scope: "/",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "/icons/maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // App shell only. Large marketing images (og/, brand posters, icons) load on demand from the network.
        globPatterns: ["**/*.{js,css,html,ico}", "brand/*-128.webp"],
        // The Spline 3D runtime chunks are large (multi-MB) and only needed on desktop hero views:
        // never precache them. They are cached on demand (see runtimeCaching below).
        globIgnores: [
          "**/react-spline-*",
          "**/physics-*",
          "**/gaussian-splat-compression-*",
          "**/opentype-*",
          "**/navmesh-*",
          "**/howler-*",
          "**/boolean-*",
          "**/process-*",
          "**/downloads/**",
        ],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/\.well-known\//, /^\/downloads\//],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        // Only GET requests are ever cached by Workbox; form POSTs go straight to the network.
        runtimeCaching: [
          {
            // Self-hosted fonts are content-hashed and immutable: cache once, serve instantly offline.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /\.woff2$/.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: "fonts",
              expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.hostname === "forms.tophcomm.systems",
            handler: "NetworkOnly",
          },
          {
            // Same-origin Spline runtime chunks: cache after first use, bounded.
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && /\/assets\/(react-spline|physics|gaussian-splat-compression|opentype|navmesh|howler|boolean|process)-/.test(url.pathname),
            handler: "CacheFirst",
            options: {
              cacheName: "spline-runtime",
              expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  build: {
    target: "es2020",
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          motion: ["framer-motion"],
          forms: ["react-hook-form", "zod", "@hookform/resolvers"],
        },
      },
    },
  },
});
