import type { ReactNode } from "react";
import type { SiteConfig } from "@/lib/site-config";
import type { PageContent } from "@/lib/content";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { CopyText, SectionBody } from "./ContentBits";

export function LegalPage({
  content,
  config,
  currentPath,
  children,
}: {
  content: PageContent;
  config: SiteConfig;
  currentPath: string;
  children?: ReactNode;
}) {
  const strings = uiStringsFor(config.language);
  const sections = content.sections ?? [];
  return (
    <>
      <SiteHeader config={config} currentPath={currentPath} strings={strings} />
      <main id="main-content" className="page-main">
        <section className="page-hero container">
          <h1>{content.h1}</h1>
          {content.heroText ? <p className="lead"><CopyText text={content.heroText} /></p> : null}
        </section>
        {children}
        {sections.map((section) => (
          <section key={section.id} id={section.id} className="page-section">
            <div className="container reading-column">
              <h2>{section.title}</h2>
              <SectionBody section={section} />
            </div>
          </section>
        ))}
        {content.faq && content.faq.length > 0 ? (
          <section className="home-faq" id="faq">
            <div className="container">
              <div className="faq-list">
                {content.faq.map((item) => (
                  <details key={item.question}>
                    <summary>{item.question}</summary>
                    <div><CopyText text={item.answer} /></div>
                  </details>
                ))}
              </div>
            </div>
          </section>
        ) : null}
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}
