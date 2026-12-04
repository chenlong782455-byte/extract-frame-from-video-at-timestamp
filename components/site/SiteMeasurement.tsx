"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import type { AnalyticsTags } from "@/lib/site-config";
import { reportSiteEvent } from "@/lib/site-events";

type MeasurementWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  plausible?: ((...args: unknown[]) => void) & { q?: unknown[] };
  clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
};

function loadScript(src: string, id: string, token?: string): void {
  if (document.getElementById(id)) return;
  const script = document.createElement("script");
  script.id = id;
  script.src = src;
  script.async = true;
  if (token) script.setAttribute("data-cf-beacon", JSON.stringify({ token }));
  document.head.appendChild(script);
}

function installConfiguredTags(tags: AnalyticsTags): void {
  // External measurement belongs to production only. First-party events still
  // run on preview so the deployed route and tool actions can be verified.
  if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
  const target = window as MeasurementWindow;
  const gaId = tags.ga4;
  const gtmId = tags.gtm;
  const plausibleDomain = tags.plausible?.domain;
  const clarityId = tags.clarity;
  const cloudflareToken = tags.cloudflare?.token;

  if (gaId || gtmId) {
    const dataLayer = (target.dataLayer ??= []);
    target.gtag ??= (...args: unknown[]) => dataLayer.push(args);
    target.gtag("js", new Date());
    if (gaId) {
      target.gtag("config", gaId, { send_page_view: false });
      loadScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`, "site-ga4");
    }
    if (gtmId) {
      loadScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gtmId)}`, "site-gtm");
    }
  }
  if (plausibleDomain) {
    const queue: unknown[] = [];
    target.plausible = Object.assign((...args: unknown[]) => { queue.push(args); }, { q: queue });
    loadScript("https://plausible.io/js/script.js", "site-plausible");
    document.getElementById("site-plausible")?.setAttribute("data-domain", plausibleDomain);
  }
  if (clarityId) {
    const queue: unknown[] = [];
    target.clarity = Object.assign((...args: unknown[]) => { queue.push(args); }, { q: queue });
    loadScript(`https://www.clarity.ms/tag/${encodeURIComponent(clarityId)}`, "site-clarity");
  }
  if (cloudflareToken) {
    loadScript("https://static.cloudflareinsights.com/beacon.min.js", "site-cloudflare", cloudflareToken);
  }
}

export default function SiteMeasurement({ tags = {} }: { tags?: AnalyticsTags }) {
  const pathname = usePathname();
  const pageViewReported = useRef(false);
  useEffect(() => {
    installConfiguredTags(tags);
  }, [pathname, tags]);
  // A page view is an event with its own entrance, not a tool-task event.
  // Report only the first view: this site has no client-side route changes.
  useEffect(() => {
    if (pageViewReported.current) return;
    pageViewReported.current = true;
    reportSiteEvent("page_view");
  }, []);
  return null;
}
