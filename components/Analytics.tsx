"use client";

import { useEffect } from "react";
import siteConfig from "@/lib/site-config.json";

type AnalyticsTags = {
  ga4?: string;
  gtm?: string;
  plausible?: { src?: string; domain?: string };
  clarity?: string;
  cloudflare?: string;
};

const analyticsTags: AnalyticsTags =
  (siteConfig as { analyticsTags?: AnalyticsTags }).analyticsTags ?? {};

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/**
 * The owner's site measurement (GA4, Clarity, Google Tag Manager, Cloudflare
 * Web Analytics, Plausible). Renders nothing: on the production build only it
 * reads lib/site-config.json analyticsTags and appends each vendor's tag whose
 * key is configured, so a later id change needs only a config edit.
 */
export function Analytics() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    if (document.documentElement.dataset.analyticsTagsLoaded === "1") return;
    document.documentElement.dataset.analyticsTagsLoaded = "1";

    // GA4: gtag bootstrap, then the gtag.js loader.
    if (analyticsTags.ga4) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () {
        // eslint-disable-next-line prefer-rest-params
        window.dataLayer?.push(arguments);
      };
      window.gtag("js", new Date());
      window.gtag("config", analyticsTags.ga4);
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(analyticsTags.ga4)}`;
      document.head.appendChild(script);
    }

    // Clarity: queue bootstrap, then the tag.
    if (analyticsTags.clarity) {
      const w = window as typeof window & {
        clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
      };
      w.clarity = w.clarity || function clarity(...args: unknown[]) {
        (w.clarity!.q = w.clarity!.q || []).push(args);
      };
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://www.clarity.ms/tag/${encodeURIComponent(analyticsTags.clarity)}`;
      document.head.appendChild(script);
    }

    // Google Tag Manager: dataLayer gtm.start, then the container.
    if (analyticsTags.gtm) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(analyticsTags.gtm)}`;
      document.head.appendChild(script);
    }

    // Cloudflare Web Analytics: the beacon with its token attribute.
    if (analyticsTags.cloudflare) {
      const script = document.createElement("script");
      script.defer = true;
      script.src = "https://static.cloudflareinsights.com/beacon.min.js";
      script.setAttribute("data-cf-beacon", JSON.stringify({ token: analyticsTags.cloudflare }));
      document.head.appendChild(script);
    }

    // Plausible: src and domain straight from the config.
    if (analyticsTags.plausible?.src) {
      const script = document.createElement("script");
      script.defer = true;
      if (analyticsTags.plausible.domain) {
        script.setAttribute("data-domain", analyticsTags.plausible.domain);
      }
      script.src = analyticsTags.plausible.src;
      document.head.appendChild(script);
    }
  }, []);

  return null;
}
