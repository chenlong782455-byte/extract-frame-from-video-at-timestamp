import type { NativeRouteProps } from "./registry";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import ExtractFrameTool from "./ExtractFrameTool";
import { CopyText, SectionBody } from "./ContentBits";

export default function HomePage({ content: home, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  return <>
    <SiteHeader config={config} currentPath="/" />
    <main id="main-content">
      <section className="home-hero">
        <div className="container">
          <header className="hero-copy">
            <h1>{home.h1}</h1>
            <div className="hero-lede"><CopyText text={home.heroText} /></div>
          </header>
          <ExtractFrameTool strings={strings} />
          <nav className="home-ctas" aria-label="On this page">
            {home.ctas.map((cta) => <a className="quiet-link" href={cta.href} key={cta.href}>{cta.label}</a>)}
          </nav>
        </div>
      </section>
      {home.sections.map((section) => <section className={`home-section section-${section.id}`} id={section.id} key={section.id}>
        <div className="container">
          <header className="section-heading"><h2>{section.title}</h2></header>
          <SectionBody section={section} />
          {section.video ? <figure className="section-video"><video src={section.video.src} controls playsInline preload="none" aria-label={section.video.title} /><figcaption>{section.video.title}</figcaption></figure> : null}
          {section.id === home.sections[home.sections.length - 1]?.id ? <a className="button button-primary closing-tool-link" href="#tool">{strings.start}</a> : null}
        </div>
      </section>)}
      {home.faq?.length ? <section className="home-section home-faq" aria-labelledby="faq-title"><div className="container reading-column"><h2 id="faq-title">Common questions</h2><div className="faq-list">{home.faq.map((item) => <details key={item.question}><summary>{item.question}</summary><div><CopyText text={item.answer} /></div></details>)}</div></div></section> : null}
      <section className="home-section home-close" aria-label="Back to the tool">
        <div className="container reading-column">
          <p>Ready when you are. Open a video and pick the frame.</p>
          <a className="button button-primary" href="#tool">Choose video</a>
        </div>
      </section>
    </main>
    <SiteFooter config={config} />
  </>;
}
