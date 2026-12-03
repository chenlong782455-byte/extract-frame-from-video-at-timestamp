import type { NativeRouteProps } from "./registry";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { CopyText, SectionBody } from "./ContentBits";

export default function PricingPage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const sections = content.sections ?? [];
  return (
    <>
      <SiteHeader config={config} currentPath="/pricing/" strings={strings} />
      <main id="main-content">
        <section className="page-hero">
          <div className="container">
            <h1>{content.h1}</h1>
            <p className="lead"><CopyText text={content.heroText ?? ""} /></p>
          </div>
        </section>
        {sections.map((section) => (
          <section className="page-section" id={section.id} key={section.id}>
            <div className="container">
              {section.id === "plans" ? (
                <div className="plan-board">
                  <div className="billing-toggle">
                    <input type="radio" name="billing" id="billing-month" value="month" defaultChecked />
                    <label htmlFor="billing-month">Monthly</label>
                    <input type="radio" name="billing" id="billing-year" value="year" />
                    <label htmlFor="billing-year">Yearly</label>
                  </div>
                  <div className="plan-cards">
                    <article className="plan-card">
                      <h2>Free</h2>
                      <p className="plan-price"><span>$0</span></p>
                      <p>Save a still from your video without an account.</p>
                      <a className="button button-secondary" href="/">Extract a frame</a>
                    </article>
                    <article className="plan-card plan-card-paid" data-billing="monthly">
                      <h2>Workflow</h2>
                      <p className="plan-price"><span>$2.99</span> /month</p>
                      <p>Keep your handoffs organized as new jobs come in. Billed $2.99 monthly.</p>
                      <a className="button button-primary" href="/api/pay/checkout?plan=workflow" data-shipsite-checkout data-product="workflow">Choose monthly Workflow</a>
                    </article>
                    <article className="plan-card plan-card-paid billing-year" data-billing="yearly">
                      <h2>Workflow</h2>
                      <p className="plan-price"><span>$2.49</span> /month</p>
                      <p>Save 17%. Billed $29.90 yearly. For recordings you deliver throughout the year.</p>
                      <a className="button button-primary" href="/api/pay/checkout?plan=workflow_yearly" data-shipsite-checkout data-product="workflow_yearly">Choose yearly Workflow</a>
                    </article>
                  </div>
                </div>
              ) : null}
              <h2>{section.title}</h2>
              <SectionBody section={section} />
              {section.table?.lastCheckedAt ? <p className="checked-at">Checked <time dateTime={section.table.lastCheckedAt}>{section.table.lastCheckedAt.slice(0, 10)}</time></p> : null}
            </div>
          </section>
        ))}
        {content.faq?.length ? (
          <section className="home-faq" id="faq">
            <div className="container">
              <h2>Questions</h2>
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
