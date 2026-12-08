import type { NativeRouteProps } from "./registry";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { CopyText } from "./ContentBits";

/** Show an FFmpeg command as a copyable line, never as a runnable control. */
function CommandLine({ text }: { text: string }) {
  const match = text.match(/^(.*?)(ffmpeg\s.+)$/);
  if (!match) return <CopyText text={text} />;
  return (
    <>
      {match[1]}
      <code className="command-line">{match[2]}</code>
    </>
  );
}

export default function FfmpegExtractFramePage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const primary = content.ctas?.find((cta) => cta.primary) ?? content.ctas?.[0];
  const intro = content.sections.find((section) => section.id === "static-how-to");
  const seeks = content.sections.find((section) => section.id === "two-seeks");
  const timestamp = content.sections.find((section) => section.id === "same-moment");
  const formats = content.sections.find((section) => section.id === "png-or-jpg");
  const verify = content.sections.find((section) => section.id === "verify-the-still");
  const failure = content.sections.find((section) => section.id === "when-it-fails");
  const without = content.sections.find((section) => section.id === "without-ffmpeg");
  const rest = content.sections.filter(
    (section) =>
      !["static-how-to", "two-seeks", "same-moment", "png-or-jpg", "verify-the-still", "when-it-fails", "without-ffmpeg"].includes(section.id),
  );

  return (
    <>
      <SiteHeader config={config} currentPath="/ffmpeg-extract-frame/" strings={strings} />
      <main id="main-content" className="page-main about-page guide-page">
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

          {intro ? (
            <section className="page-section" id={intro.id} aria-labelledby="guide-intro-heading">
              <div className="container reading-column">
                <h2 id="guide-intro-heading">{intro.title}</h2>
                {intro.body ? <p><CopyText text={intro.body} /></p> : null}
              </div>
            </section>
          ) : null}

          {seeks ? (
            <section className="page-section about-band" id={seeks.id} aria-labelledby="guide-seeks-heading">
              <div className="container">
                <div className="section-heading">
                  <h2 id="guide-seeks-heading">{seeks.title}</h2>
                  {seeks.body ? <p><CopyText text={seeks.body} /></p> : null}
                </div>
                <ul className="about-facts">
                  {(seeks.items || []).map((item) => (
                    <li key={item.title}>
                      <h3>{item.title}</h3>
                      <p><CommandLine text={item.body} /></p>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          ) : null}

          {timestamp || formats ? (
            <section className="page-section" id={timestamp?.id ?? formats?.id} aria-labelledby="guide-write-heading">
              <div className="container about-split">
                {timestamp ? (
                  <div className="reading-column" id={timestamp.id}>
                    <h2 id="guide-write-heading">{timestamp.title}</h2>
                    {timestamp.body ? <p><CopyText text={timestamp.body} /></p> : null}
                  </div>
                ) : null}
                {formats ? (
                  <div id={formats.id}>
                    <h2>{formats.title}</h2>
                    {formats.body ? <p className="section-note"><CopyText text={formats.body} /></p> : null}
                    <ul className="about-facts about-facts-stack">
                      {(formats.items || []).map((item) => (
                        <li key={item.title}>
                          <h3>{item.title}</h3>
                          <p><CopyText text={item.body} /></p>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          {verify || failure ? (
            <section className="page-section about-band" id={verify?.id ?? failure?.id} aria-labelledby="guide-verify-heading">
              <div className="container">
                <ul className="about-facts">
                  {verify ? (
                    <li id={verify.id}>
                      <h2 id="guide-verify-heading">{verify.title}</h2>
                      {verify.body ? <p><CopyText text={verify.body} /></p> : null}
                    </li>
                  ) : null}
                  {failure ? (
                    <li id={failure.id}>
                      <h2>{failure.title}</h2>
                      {failure.body ? <p><CopyText text={failure.body} /></p> : null}
                    </li>
                  ) : null}
                </ul>
              </div>
            </section>
          ) : null}

          {rest.map((section) => (
            <section className="page-section" id={section.id} key={section.id}>
              <div className="container reading-column">
                <h2>{section.title}</h2>
                {section.body ? <p><CopyText text={section.body} /></p> : null}
              </div>
            </section>
          ))}

          {without ? (
            <section className="page-section home-close" id={without.id} aria-labelledby="guide-without-heading">
              <div className="container reading-column">
                <h2 id="guide-without-heading">{without.title}</h2>
                {without.body ? <p><CopyText text={without.body} /></p> : null}
                <a className="button button-primary" href="/">Extract a frame</a>
                <p className="close-note">Making a lyric video? The same extractor has a <a href="/ai-lyric-video-maker/">lyric-video preset</a> that points its sample and wording at song footage.</p>
              </div>
            </section>
          ) : null}
        </article>
      </main>
      <SiteFooter config={config} strings={strings} />
    </>
  );
}
