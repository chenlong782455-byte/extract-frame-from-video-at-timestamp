import type { NativeRouteProps } from "./registry";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { CopyText } from "./ContentBits";

export default function AboutPage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const method = content.sections.find((section) => section.id === "method");
  const scope = content.sections.find((section) => section.id === "scope");
  const operator = content.sections.find((section) => section.id === "operator");
  const primary = content.ctas?.find((cta) => cta.primary) ?? content.ctas?.[0];

  return (
    <>
      <SiteHeader config={config} currentPath="/about/" strings={strings} />
      <main id="main-content" className="page-main about-page">
        <article>
        <section className="page-hero">
          <div className="container">
            <div className="reading-column">
              <h1>{content.h1}</h1>
              {content.heroText ? <p className="lead"><CopyText text={content.heroText} /></p> : null}
            </div>
            {primary ? (
              <p className="about-cta">
                <a className="button button-primary" href={primary.href}>
                  {primary.label}
                </a>
              </p>
            ) : null}
          </div>
        </section>

        {method ? (
        <section className="page-section" id={method.id} aria-labelledby="about-method-heading">
          <div className="container">
            <div className="section-heading">
              <h2 id="about-method-heading">{method.title}</h2>
            </div>
            <div className="about-split">
              <div className="copy-text">
                {(method.body || "")
                  .split(/\n\n+/)
                  .filter(Boolean)
                  .map((paragraph, index) => (
                    <p key={index}>
                      <CopyText text={paragraph} />
                    </p>
                  ))}
              </div>
              <ol className="about-steps">
                {(method.steps || []).map((step, index) => (
                  <li key={step.title}>
                    <span>{index + 1}</span>
                    <div>
                      <h3>{step.title}</h3>
                      <p>
                        <CopyText text={step.body} />
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>
        ) : null}

        {scope ? (
        <section className="page-section about-band" id={scope.id} aria-labelledby="about-scope-heading">
          <div className="container">
            <div className="section-heading">
              <h2 id="about-scope-heading">{scope.title}</h2>
              {scope.body ? (
                <p>
                  <CopyText text={scope.body} />
                </p>
              ) : null}
            </div>
            <ul className="about-facts">
              {(scope.items || []).map((item) => (
                <li key={item.title}>
                  <h3>{item.title}</h3>
                  <p>
                    <CopyText text={item.body} />
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>
        ) : null}

        {operator ? (
        <section className="page-section" id={operator.id} aria-labelledby="about-operator-heading">
          <div className="container about-operator">
            <div className="section-heading reading-column">
              <h2 id="about-operator-heading">{operator.title}</h2>
            </div>
            <div className="copy-text">
              {(operator.body || "")
                .split(/\n\n+/)
                .filter(Boolean)
                .map((paragraph, index) => (
                  <p key={index}>
                    <CopyText text={paragraph} />
                  </p>
                ))}
            </div>
            <ul className="about-facts about-facts-quiet">
              {(operator.items || []).map((item) => (
                <li key={item.title}>
                  <h3>{item.title}</h3>
                  <p>
                    <CopyText text={item.body} />
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>
        ) : null}
        </article>
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}
