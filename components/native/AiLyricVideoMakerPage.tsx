import type { NativeRouteProps } from "./registry";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import ExtractFrameTool from "./ExtractFrameTool";
import { CopyText, SectionBody } from "./ContentBits";

// The lyric preset: the same engine with words and a song-footage sample pointed at this
// page's job, and the JPG save the page copy promises. The home tool passes nothing and
// keeps its tutorial sample, its PNG-only save and every behaviour it was checked with.
const lyricToolStrings: Record<string, string> = {
  chooseFile: "Open your song footage",
  sampleLoad: "Load a song-footage sample",
  sampleLoading: "Loading song-footage sample…",
  loadingSample: "Loading song-footage sample…",
  dropHint: "Drop your song footage here (MP4 or WebM), or choose a file.",
  unreadable: "This video could not be decoded. Try an MP4 or WebM with a supported video track, or test the sample recording.",
  sampleFailed: "The sample recording could not be loaded. Check your connection and try again.",
  nativeNote: "Original pixels · PNG or JPG · no upscale",
  sampleName: "lyric-video-sample.webm",
  sampleTitle: "Anchors Aweigh by 215th Army Band's “Liberty Winds”",
  sampleCreator: "215th Army Band, U.S. Army",
  sampleLicence: "Public domain",
  sampleSource: "https://commons.wikimedia.org/wiki/File:Anchors_Aweigh_by_215th_Army_Band%27s_%22Liberty_Winds%22.webm",
  sampleSourceLabel: "Wikimedia Commons",
};

export default function AiLyricVideoMakerPage({ content, config }: NativeRouteProps) {
  const strings = { ...uiStringsFor(config.language), ...lyricToolStrings };
  return <>
    <SiteHeader config={config} currentPath="/ai-lyric-video-maker/" />
    <main id="main-content">
      <section className="home-hero">
        <div className="container">
          <header className="hero-copy">
            <h1>{content.h1}</h1>
            <div className="hero-lede"><CopyText text={content.heroText} /></div>
          </header>
          <ExtractFrameTool
            strings={strings}
            jpg
            sample={{ url: "/samples/lyric-video-sample.webm", name: "lyric-video-sample.webm", tag: "lyric-video-sample" }}
          />
          <nav className="home-ctas" aria-label="Related pages">
            {content.ctas.map((cta) => <a className="quiet-link" href={cta.href} key={cta.href}>{cta.label}</a>)}
          </nav>
        </div>
      </section>
      {content.sections.map((section) => <section className={`home-section section-${section.id}`} id={section.id} key={section.id}>
        <div className="container">
          <header className="section-heading"><h2>{section.title}</h2></header>
          <SectionBody section={section} />
        </div>
      </section>)}
      {content.faq?.length ? <section className="home-section home-faq" aria-labelledby="faq-title"><div className="container reading-column"><h2 id="faq-title">Common questions</h2><div className="faq-list">{content.faq.map((item) => <details key={item.question}><summary>{item.question}</summary><div><CopyText text={item.answer} /></div></details>)}</div></div></section> : null}
      <section className="home-section home-close" aria-label="Back to the tool">
        <div className="container reading-column">
          <p>Pick your frame when you are ready.</p>
          <a className="button button-primary" href="#tool">Extract a frame</a>
        </div>
      </section>
    </main>
    <SiteFooter config={config} />
  </>;
}
