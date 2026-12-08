"use client";

import siteConfig from "./site-config.json";

/**
 * First-party measurement. Never file names, frame data, emails or payment ids.
 * runtimePrivacy.analytics is "aggregate": no visitor id is stored.
 * Tag ids come from lib/site-config.json analyticsTags, the same source the
 * page loaders use. An empty object means no third-party tags are configured.
 */
export type AnalyticsTags = {
  ga4?: string;
  ga4MeasurementId?: string;
  gtm?: string;
  plausible?: string | { src?: string; domain?: string };
  plausibleDomain?: string;
  clarity?: string;
  clarityProjectId?: string;
  cloudflare?: string;
  cloudflareBeacon?: string;
};

export const analyticsTags = (
  (siteConfig as { analyticsTags?: AnalyticsTags }).analyticsTags ?? {}
) satisfies AnalyticsTags;

export type SiteEventName =
  | "task_start"
  | "task_complete"
  | "export"
  | "checkout"
  | "task_failure"
  | "task_error"
  | "page_view"
  | "price_view"
  | "tool_job"
  | "paywall_shown"
  | "upgrade_clicked";

type EventProps = Record<string, string | number | boolean | null>;

type QueuedEvent = { name: SiteEventName; path: string; at: string };

declare global {
  interface Window {
    __shipsiteEvents?: QueuedEvent[];
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    plausible?: (name: string, options?: { props?: Record<string, unknown>; u?: string }) => void;
    clarity?: (...args: unknown[]) => void;
  }
}

const REQUIRED: readonly SiteEventName[] = [
  "task_start",
  "task_complete",
  "export",
  "checkout",
  "task_failure",
  "task_error",
  "page_view",
  "price_view",
  "tool_job",
  "paywall_shown",
  "upgrade_clicked",
];

/** Names the page may report. purchase, refund and checkout aliases stay on the Worker. */
const PAGE_NAMES = new Set<SiteEventName>([
  "task_start",
  "task_complete",
  "export",
  "checkout",
  "task_failure",
  "task_error",
  "page_view",
  "price_view",
  "tool_job",
  "paywall_shown",
  "upgrade_clicked",
]);

let attemptId = "";
let attemptStarted = false;
let lastViewedPath = "";

export function beginAttempt(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  attemptId = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return attemptId;
}

export function currentAttempt(): string {
  return attemptId;
}

type ClarityTag = ((...args: unknown[]) => void) & { q?: unknown[] };

/**
 * Append the owner's measurement tags from lib/site-config.json analyticsTags
 * to the document head. Called by components/Analytics.tsx on the production
 * build only (NEXT_PUBLIC_BUILD_ENV=production), and kept as a fallback on the
 * page's first recorded event. Each vendor loads only when its key is present;
 * an empty analyticsTags loads nothing. A preview build never reaches here.
 */
export function loadAnalyticsTags(): void {
  if (typeof document === "undefined") return;
  // Measurement loads on the production build only, never on a preview.
  if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
  if (document.documentElement.dataset.analyticsTagsLoaded === "1") return;
  document.documentElement.dataset.analyticsTagsLoaded = "1";
  const tags = analyticsTags;
  const ga4 = tags.ga4MeasurementId || tags.ga4;
  const gtm = tags.gtm;
  const plausible = typeof tags.plausible === "object" ? tags.plausible : undefined;
  const clarity = tags.clarityProjectId || tags.clarity;
  const cloudflare = tags.cloudflareBeacon || tags.cloudflare;
  if (ga4) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { window.dataLayer?.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", ga4);
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4)}`;
    document.head.appendChild(script);
  }
  if (gtm) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtm)}`;
    document.head.appendChild(script);
  }
  if (plausible?.src) {
    const script = document.createElement("script");
    script.defer = true;
    script.dataset.domain = plausible.domain ?? "";
    script.src = plausible.src;
    document.head.appendChild(script);
  }
  if (clarity) {
    if (!window.clarity) {
      window.clarity = function () {
        const fn = window.clarity as ClarityTag;
        fn.q = fn.q || [];
        fn.q.push(arguments);
      } as ClarityTag;
    }
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.clarity.ms/tag/${encodeURIComponent(clarity)}`;
    document.head.appendChild(script);
  }
  if (cloudflare) {
    const script = document.createElement("script");
    script.defer = true;
    script.src = "https://static.cloudflareinsights.com/beacon.min.js";
    script.dataset.cfBeacon = JSON.stringify({ token: cloudflare });
    document.head.appendChild(script);
  }
}

/**
 * Record one key action at the moment it happens. Never file names, frame
 * data, emails or payment ids. mode "none" records nothing.
 * page_view fires when the visitor opens a page or moves to another one
 * (the header's pathname effect), not from a module import. The first
 * recorded view of the browser session — a typed URL, a bookmark, an
 * external link or a reload — is marked as the entrance.
 * A second call for the same path is ignored.
 */
export function recordSiteEvent(name: SiteEventName, props: EventProps = {}): void {
  if (typeof window === "undefined") return;
  if (!REQUIRED.includes(name) || !PAGE_NAMES.has(name)) return;
  if ((siteConfig as { measurement?: { mode?: string } }).measurement?.mode === "none") return;
  loadAnalyticsTags();
  const path = typeof props.path === "string" && props.path.startsWith("/")
    ? props.path
    : `${window.location.pathname}${window.location.search}`;
  const sent: EventProps = { ...props };
  if (name === "page_view") {
    if (lastViewedPath === path) return;
    // First recorded view of the session: the visitor arrived here directly
    // (typed URL, bookmark, external link or reload), so it is the entrance.
    const entrance = lastViewedPath === "";
    lastViewedPath = path;
    if (entrance) sent.entrance = "true";
    else delete sent.entrance;
  }
  if (name === "task_start") {
    if (attemptStarted) sent.retry = true;
    else delete sent.retry;
    attemptStarted = true;
  }
  const at = new Date().toISOString();
  const queue = (window.__shipsiteEvents ??= []);
  queue.push({ name, path, at });
  const body: { name: SiteEventName; path: string; props: EventProps } = {
    name,
    path,
    props: sent,
  };
  delete body.props.path;
  if (name !== "page_view") {
    body.props.attempt_id = typeof props.attempt_id === "string" && props.attempt_id
      ? props.attempt_id
      : attemptId || beginAttempt();
  }
  window.gtag?.("event", name, name === "page_view" ? {
    page_location: location.href,
    page_path: path,
    page_title: document.title,
  } : body.props);
  window.plausible?.(name === "page_view" ? "pageview" : name, {
    props: body.props,
    ...(name === "page_view" ? { u: location.href } : {}),
  });
  window.clarity?.("event", name);
  const payload = JSON.stringify(body);
  try {
    if (navigator.sendBeacon) {
      const sent = navigator.sendBeacon("/api/_site/events", new Blob([payload], { type: "application/json" }));
      if (sent) return;
    }
  } catch { /* fall through to fetch */ }
  void fetch("/api/_site/events", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: payload,
    keepalive: true,
  }).then((response) => {
    void response.body?.cancel();
  }).catch(() => undefined);
}
