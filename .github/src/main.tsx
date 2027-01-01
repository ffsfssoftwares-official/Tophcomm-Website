import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { registerSW } from "virtual:pwa-register";
import App from "@/App";
import { UIProvider } from "@/context/UIContext";
import { ConfigRoot } from "@/context/ConfigContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { DesignProvider } from "@/context/DesignContext";
import { initAnalytics } from "@/lib/analytics";
import { enforceFrameBusting } from "@/lib/security";
import { initGlassGlow } from "@/lib/glow";
// Self-hosted Inter (variable weight axis): no third-party font requests, nothing leaks visitor IPs to Google.
import "@fontsource-variable/inter/wght.css";
import "@/styles/index.css";

// Defence in depth against clickjacking; the authoritative control is frame-ancestors at the edge.
enforceFrameBusting();

// Installable PWA with silent auto-update.
registerSW({ immediate: true });

// Cookie-less analytics (no-op unless a token is configured).
initAnalytics();

// Facet cursor glow on glass cards (fine pointers, no reduced motion).
initGlassGlow();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HelmetProvider>
      <BrowserRouter>
        <ConfigRoot>
          <ThemeProvider>
            <DesignProvider>
              <UIProvider>
                <App />
              </UIProvider>
            </DesignProvider>
          </ThemeProvider>
        </ConfigRoot>
      </BrowserRouter>
    </HelmetProvider>
  </StrictMode>,
);
