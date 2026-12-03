import type { NativeRouteProps } from "./registry";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { CopyText } from "./ContentBits";
export default function ContactPage({ content, config }: NativeRouteProps) {
 const strings=uiStringsFor(config.language);
 return <><SiteHeader config={config} currentPath="/contact/" strings={strings}/><main id="main-content" className="container page-content"><h1>{content.h1}</h1><p className="lead"><CopyText text={content.heroText ?? ""} /></p></main><SiteFooter config={config} strings={strings}/></>;
}
