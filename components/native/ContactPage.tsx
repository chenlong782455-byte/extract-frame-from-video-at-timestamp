import type { NativeRouteProps } from "./registry";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { CopyText } from "./ContentBits";
import ContactForm from "./ContactForm";

export default function ContactPage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  return (
    <>
      <SiteHeader config={config} currentPath="/contact/" strings={strings} />
      <main id="main-content" className="container page-content">
        <h1>{content.h1}</h1>
        <p className="lead"><CopyText text={content.heroText ?? ""} /></p>
        <ContactForm strings={strings} />
        {(content.sections ?? []).map((section) => (
          <section key={section.id} id={section.id}>
            <h2>{section.title}</h2>
            {section.body ? <p><CopyText text={section.body} /></p> : null}
            {section.items?.map((item) => (
              <div key={item.title}>
                <h3>{item.title}</h3>
                <p><CopyText text={item.body ?? ""} /></p>
              </div>
            ))}
          </section>
        ))}
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}
