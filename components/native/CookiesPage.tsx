import { siteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { LegalPageBody } from "./PrivacyPage";

export default function CookiesPage({
  route,
  content,
}: import("@/components/native/registry").NativeRouteProps) {
  const c = content as unknown as Parameters<typeof LegalPageBody>[0]["content"];
  return (
    <div className="wrap">
      <SiteHeader config={siteConfig} currentPath={route.path} />
      <main id="main">
        <LegalPageBody content={c} />
      </main>
      <SiteFooter config={siteConfig} />
    </div>
  );
}
