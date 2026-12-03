import type { SiteConfig, Route } from "@/lib/site-config";
import type { PageContent as SiteContent } from "@/lib/content";
import { siteConfig } from "@/lib/site-config";

export function routes(_content: SiteContent, _locale?: unknown): Route[] {
  return siteConfig.routes;
}
