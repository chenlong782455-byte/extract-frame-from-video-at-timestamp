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

export type ShipsiteFunnelState = {
  version: string;
  ref: string;
  events: Array<{ name: string; props: Record<string, unknown>; at: string }>;
};

declare global {
  interface Window {
    __shipsiteEvents?: QueuedEvent[];
    __shipsiteFunnel?: ShipsiteFunnelState;
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    plausible?: (name: string, options?: { props?: Record<string, unknown>; u?: string }) => void;
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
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
  // Keep both calls literal: Clarity's recordings are joined to what the
  // visitor did (Studio filters on task_start, checkout), and the funnel
  // step series is built from the "funnel_step" custom tag.
  window.clarity?.("event", name);
  window.clarity?.("set", "funnel_step", name);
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

/**
 * The selling funnel's one delegate (selling-funnel.v1), copied unchanged
 * from owner-accounts.md: it reports paywall_shown and cta_click with
 * {moment, offer_id, variant, ref} for every element marked
 * data-shipsite-paywall / data-shipsite-cta, and puts
 * ?sfr=<ref>&offer=…&variant=…&moment=… on every same-origin
 * data-shipsite-cta link. The ref is 16 random hex characters made per page
 * load and kept in memory only. Self-guards on window.__shipsiteFunnel, so
 * calling it once per client effect is once per page. Type annotations were
 * added for strict TS; every statement is the plan's own.
 */
export function installShipsiteFunnel(
  track: (name: "paywall_shown" | "cta_click", props: EventProps) => void,
): ShipsiteFunnelState | null {
  if (typeof window === "undefined" || typeof document === "undefined") return null;
  if (window.__shipsiteFunnel) return window.__shipsiteFunnel;
  var MOMENTS = ["wait", "limit", "result", "export", "return", "page"];
  var TAG = /^[a-z0-9][a-z0-9_.-]{0,39}$/i;
  var VARIANT = /^(?:[a-z0-9][a-z0-9_.-]{0,39}|[a-z][a-z0-9_]{2,15}:[a-z][a-z0-9_]{0,7}(?:,[a-z][a-z0-9_]{2,15}:[a-z][a-z0-9_]{0,7})*)$/;
  var ref = Array.from(crypto.getRandomValues(new Uint8Array(8)), function (b) { return b.toString(16).padStart(2, "0"); }).join("");
  var state: ShipsiteFunnelState = { version: "selling-funnel.v1", ref: ref, events: [] };
  window.__shipsiteFunnel = state;
  function own(el: Element) {
    var out: Record<string, string> = {};
    var moment = el.getAttribute("data-shipsite-moment");
    if (moment && MOMENTS.indexOf(moment) >= 0) out.moment = moment;
    var offer = el.getAttribute("data-shipsite-offer");
    if (offer && TAG.test(offer)) out.offer_id = offer;
    var variant = el.getAttribute("data-shipsite-variant");
    if (variant && variant.length <= 80 && VARIANT.test(variant)) out.variant = variant;
    return out;
  }
  function tagsOf(el: Element) {
    var out = own(el);
    var wall = el.closest("[data-shipsite-paywall]");
    if (wall && wall !== el) { var w = own(wall); for (var key in w) if (!(key in out)) out[key] = w[key]; }
    return out;
  }
  function report(name: "paywall_shown" | "cta_click", props: EventProps) {
    var body = Object.assign({}, props, { ref: ref });
    state.events.push({ name: name, props: body, at: new Date().toISOString() });
    try { track(name, body); } catch {}
  }
  function decorate(a: Element | null) {
    if (!a || !a.getAttribute || !a.getAttribute("href")) return;
    try {
      var url = new URL(a.getAttribute("href") as string, location.href);
      if (url.origin !== location.origin) return;
      var t = tagsOf(a);
      url.searchParams.set("sfr", ref);
      if (t.offer_id) url.searchParams.set("offer", t.offer_id);
      if (t.variant) url.searchParams.set("variant", t.variant);
      if (t.moment) url.searchParams.set("moment", t.moment);
      var next = url.pathname + url.search + url.hash;
      if (a.getAttribute("href") !== next) a.setAttribute("href", next);
    } catch {}
  }
  function shown(el: Element) {
    if (el.closest("[hidden]") || el.closest("[aria-hidden=true]")) return false;
    var r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return false;
    var s = getComputedStyle(el);
    return s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity || 1) > 0;
  }
  var showing = new WeakSet<Element>();
  function scan() {
    document.querySelectorAll("[data-shipsite-paywall]").forEach(function (el) {
      var now = shown(el);
      if (now && !showing.has(el)) { showing.add(el); report("paywall_shown", tagsOf(el)); }
      else if (!now && showing.has(el)) showing.delete(el);
    });
    document.querySelectorAll("a[data-shipsite-cta]").forEach(decorate);
  }
  document.addEventListener("click", function (event) {
    var el = event.target && (event.target as Element).closest ? (event.target as Element).closest("[data-shipsite-cta]") : null;
    if (!el) return;
    var a = el.closest("a[href]");
    if (a) decorate(a);
    report("cta_click", tagsOf(el));
  }, true);
  var pending = false;
  function later() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () { pending = false; scan(); });
  }
  new MutationObserver(later).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden", "class", "style", "open", "data-state", "aria-hidden"] });
  // A card that fades or grows in becomes visible after its last mutation: read it again when the motion ends.
  document.addEventListener("transitionend", later, true);
  document.addEventListener("animationend", later, true);
  window.addEventListener("load", later);
  scan();
  return state;
}
