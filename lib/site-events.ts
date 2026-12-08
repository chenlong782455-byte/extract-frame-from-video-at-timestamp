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
  | "upgrade_clicked"
  | "cta_click";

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
  "cta_click",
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
  "cta_click",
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

export function loadAnalyticsTags(): void {
  // Site measurement (GA4, Clarity, GTM, Cloudflare, Plausible) lives in
  // components/Analytics.tsx: it reads lib/site-config.json analyticsTags and
  // appends the vendor scripts there, on the production build only.
  void analyticsTags;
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
