"use client";

// The owner's measurement, installed from lib/site-config.json's
// `analyticsTags` — the one place the ids live, so a later id change needs no
// code. Renders nothing: in the browser it appends each vendor tag to
// document.head. Production builds only (NEXT_PUBLIC_BUILD_ENV=production); a
// preview never loads a measurement tag.
import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
  }
}

export default function AnalyticsTags() {
  const enabled = process.env.NEXT_PUBLIC_BUILD_ENV === "production";

  useEffect(() => {
    if (!enabled) return;
    const tags = siteConfig.analyticsTags;
    if (!tags) return;
    const head = document.head;
    const addScript = (src: string, attrs: Record<string, string> = {}) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      for (const [name, value] of Object.entries(attrs)) {
        script.setAttribute(name, value);
      }
      head.appendChild(script);
    };

    // Google Analytics 4: gtag.js bootstrap, then its loader script.
    if (tags.ga4) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function gtag(...args: unknown[]) {
        window.dataLayer?.push(args);
      };
      window.gtag("js", new Date());
      window.gtag("config", tags.ga4);
      addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
    }

    // Microsoft Clarity: its queue stub, then the tag script.
    if (tags.clarity) {
      window.clarity =
        window.clarity ||
        function clarity(...args: unknown[]) {
          (window.clarity!.q = window.clarity!.q || []).push(args);
        };
      addScript(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
    }

    // Google Tag Manager: the dataLayer gtm.start event, then the container loader.
    if (tags.gtm) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      addScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`);
    }

    // Cloudflare Web Analytics: the beacon with its token attribute.
    if (tags.cloudflare) {
      addScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    // Plausible: the script address and tracked domain come from the config.
    if (tags.plausible?.src) {
      addScript(tags.plausible.src, { "data-domain": tags.plausible.domain ?? "" });
    }
  }, [enabled]);

  return null;
}
