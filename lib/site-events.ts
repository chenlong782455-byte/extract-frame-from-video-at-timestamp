export type SiteEventName =
  | "page_view"
  | "task_start"
  | "task_complete"
  | "task_error"
  | "task_failure"
  | "tool_job"
  | "export"
  | "checkout"
  | "purchase";

export type SiteEventProps = Record<string, string | number | boolean | null>;

type SiteEventRecord = {
  name: SiteEventName;
  path: string;
  props: SiteEventProps;
  occurred_at: string;
  at: string;
};

type AnalyticsWindow = Window & {
  __shipsiteEvents?: SiteEventRecord[];
  dataLayer?: Record<string, unknown>[];
  gtag?: (...args: unknown[]) => void;
  plausible?: ((name: string, options?: { props: SiteEventProps }) => void) & { q?: unknown[] };
  clarity?: (...args: unknown[]) => void;
};

const ALLOWED = new Set<SiteEventName>([
  "page_view",
  "task_start",
  "task_complete",
  "task_failure",
  "export",
  "checkout",
  "purchase",
]);

/** The site's only measurement entry point. Call it when the action happens, never on page load. */
export function reportSiteEvent(name: SiteEventName, props: SiteEventProps = {}): void {
  if (typeof window === "undefined" || !ALLOWED.has(name)) return;
  const path = window.location.pathname || "/";
  const occurredAt = new Date().toISOString();
  const event: SiteEventRecord = { name, path, props, occurred_at: occurredAt, at: occurredAt };
  const target = window as AnalyticsWindow;
  (target.__shipsiteEvents ??= []).push(event);
  target.dataLayer?.push({ name, path, at: occurredAt });
  target.gtag?.("event", name, props);
  target.plausible?.(name, { props });
  target.clarity?.("event", name);

  const body = JSON.stringify({ name, path, props });
  if (typeof navigator.sendBeacon === "function") {
    const blob = new Blob([body], { type: "application/json" });
    if (navigator.sendBeacon("/api/_site/events", blob)) return;
  }
  void fetch("/api/_site/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    credentials: "omit",
    keepalive: true,
  }).then((response) => response.body?.cancel()).catch(() => {});
}
