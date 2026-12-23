import { siteConfig } from "@/lib/site-config";
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import FrameTool from "./FrameTool";

type Inline = string;

/** Render the copy's [text](href) links and plain text, in order. */
function InlineText({ text }: { text: Inline }): ReactNode {
  const parts = text.split(/(\[[^\]]+\]\([^)]+\))/g);
  return (
    <>
      {parts.map((part, i) => {
        const m = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (m) {
          const href = m[2];
          return href.startsWith("/") ? (
            <Link key={i} href={href}>{m[1]}</Link>
          ) : (
            <a key={i} href={href} target="_blank" rel="noopener noreferrer">{m[1]}</a>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}

type Item = { title: string; body: string };
type Section = { id: string; title: string; body: string; steps?: Item[]; items?: Item[] };

/** A visual anchor drawn in code, showing what the section's copy says.
 *  Facts only: every label in these figures comes from the page's own text. */
function PipelineFigure() {
  return (
    <figure className="ss-figure">
      <svg
        viewBox="0 0 760 150"
        role="img"
        aria-label="Your video file, the timecode you type, and the frame it saves as a lossless PNG — decoded and saved in your browser."
      >
        <rect className="fx-box" x="10" y="40" width="170" height="70" rx="10" />
        <text x="95" y="70" textAnchor="middle">Your video</text>
        <text className="fx-sub" x="95" y="92" textAnchor="middle">MP4 · WebM, on this device</text>
        <g className="fx-flow">
          <line x1="188" y1="75" x2="246" y2="75" />
          <polygon points="246,69 260,75 246,81" />
        </g>
        <rect className="fx-accent" x="268" y="40" width="190" height="70" rx="10" />
        <text className="fx-sub" x="363" y="66" textAnchor="middle">The timecode you type</text>
        <text className="fx-mono fx-accent-text" x="363" y="94" textAnchor="middle">00:04:17.500</text>
        <g className="fx-flow">
          <line x1="466" y1="75" x2="524" y2="75" />
          <polygon points="524,69 538,75 524,81" />
        </g>
        <rect className="fx-box" x="546" y="40" width="204" height="70" rx="10" />
        <text x="648" y="70" textAnchor="middle">The frame, as PNG</text>
        <text className="fx-sub" x="648" y="92" textAnchor="middle">native size, lossless</text>
      </svg>
      <figcaption>
        The browser decodes the file, cuts the frame at the timecode you typed and saves it as a
        lossless PNG at the video&apos;s own size — nothing is uploaded.
      </figcaption>
    </figure>
  );
}

function FormatsTable() {
  return (
    <div className="ss-scroll ss-quick-table">
      <table>
        <caption>The output at a glance</caption>
        <tbody>
          <tr>
            <th scope="row">Output</th>
            <td>PNG — lossless, no JPG artifacts added to the frame.</td>
          </tr>
          <tr>
            <th scope="row">Frame size</th>
            <td>Native: a 4K video gives a 3840×2160 frame, not a scaled preview.</td>
          </tr>
          <tr>
            <th scope="row">Accuracy</th>
            <td>Steps through decoded frames at the video&apos;s own frame rate; both the requested and the actual time are shown.</td>
          </tr>
          <tr>
            <th scope="row">Batch export</th>
            <td>A numbered image sequence inside one ZIP.</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function WorkedExampleTable() {
  return (
    <div className="ss-scroll ss-quick-table">
      <table>
        <caption>Enter 4.200 s → the readout for frame 126</caption>
        <tbody>
          <tr>
            <th scope="row">Requested time</th>
            <td>4.200 s — the timecode typed into the timestamp field.</td>
          </tr>
          <tr>
            <th scope="row">Frame rate</th>
            <td>30 fps — reported by the video itself.</td>
          </tr>
          <tr>
            <th scope="row">Calculation</th>
            <td>126 ÷ 30 = 4.200 s — the exact position of frame 126.</td>
          </tr>
          <tr>
            <th scope="row">Actual frame time</th>
            <td>00:00:04.200 — shown as its own readout, separate from the requested time.</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function LimitsTable({ items }: { items: Item[] }) {
  return (
    <div className="ss-scroll ss-quick-table">
      <table>
        <caption>The limits, at a glance</caption>
        <tbody>
          {items.map((it) => (
            <tr key={it.title}>
              <th scope="row">{it.title}</th>
              <td><InlineText text={it.body} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const month = new Date(Date.UTC(y, (m ?? 1) - 1, 1)).toLocaleString("en-GB", { month: "long", timeZone: "UTC" });
  return `${d} ${month} ${y}`;
}

function PrivacyFigure() {
  return (
    <figure className="ss-figure">
      <svg
        viewBox="0 0 760 150"
        role="img"
        aria-label="A browser window on your device decodes the video into a PNG inside itself; the dashed line to a server is crossed out."
      >
        <rect className="fx-box" x="10" y="24" width="380" height="112" rx="10" />
        <line className="fx-line" x1="10" y1="52" x2="390" y2="52" />
        <circle className="fx-dot" cx="28" cy="38" r="4" />
        <circle className="fx-dot" cx="42" cy="38" r="4" />
        <text className="fx-sub" x="58" y="43">this page, in your browser</text>
        <rect className="fx-inner" x="30" y="68" width="120" height="52" rx="8" />
        <text className="fx-sub" x="90" y="90" textAnchor="middle">your video file</text>
        <text className="fx-sub" x="90" y="106" textAnchor="middle">decodes locally</text>
        <g className="fx-flow">
          <line x1="158" y1="94" x2="204" y2="94" />
          <polygon points="204,88 218,94 204,100" />
        </g>
        <rect className="fx-inner" x="226" y="68" width="140" height="52" rx="8" />
        <text className="fx-sub" x="296" y="90" textAnchor="middle">the frame as PNG</text>
        <text className="fx-sub" x="296" y="106" textAnchor="middle">saves to your device</text>
        <g className="fx-flow fx-dash">
          <line x1="400" y1="80" x2="560" y2="80" />
        </g>
        <rect className="fx-box" x="568" y="48" width="182" height="64" rx="10" />
        <text x="659" y="78" textAnchor="middle">a server</text>
        <text className="fx-sub" x="659" y="98" textAnchor="middle">never receives it</text>
        <g className="fx-cross">
          <line x1="450" y1="52" x2="510" y2="108" />
          <line x1="510" y1="52" x2="450" y2="108" />
        </g>
      </svg>
      <figcaption>
        Decoded locally: the frame never leaves your device — you can extract frames with the
        network cable unplugged.
      </figcaption>
    </figure>
  );
}

function AnswerFigure() {
  return (
    <figure className="ss-figure">
      <svg viewBox="0 0 730 122" role="img" aria-label="One timecode through the tool: 00:04:17.500 becomes 4.200 s, times 30 fps, frame 126, saved as a full-resolution PNG">
        <rect className="fx-box" x="8" y="34" width="190" height="54" rx="10" />
        <text x="103" y="57" textAnchor="middle">00:04:17.500</text>
        <text className="fx-sub" x="103" y="76" textAnchor="middle">the timecode you type</text>
        <g className="fx-flow">
          <line x1="198" y1="61" x2="240" y2="61" />
          <polygon points="240,55 254,61 240,67" />
        </g>
        <rect className="fx-box" x="262" y="34" width="190" height="54" rx="10" />
        <text x="357" y="57" textAnchor="middle">4.200 s × 30 fps</text>
        <text className="fx-sub" x="357" y="76" textAnchor="middle">time × frame rate</text>
        <g className="fx-flow">
          <line x1="452" y1="61" x2="494" y2="61" />
          <polygon points="494,55 508,61 494,67" />
        </g>
        <rect className="fx-inner" x="516" y="34" width="206" height="54" rx="10" />
        <text x="619" y="57" textAnchor="middle">frame 126</text>
        <text className="fx-sub" x="619" y="76" textAnchor="middle">saved as a full-resolution PNG</text>
      </svg>
      <figcaption>One timecode, one frame: the readout the tool shows for 00:04:17.500.</figcaption>
    </figure>
  );
}

function FrameSteppingFigure() {
  return (
    <figure className="ss-figure">
      <svg
        viewBox="0 0 760 140"
        role="img"
        aria-label="At 30 fps, your timecode lands between frame 125 at 4.166 s and frame 126 at 4.200 s; the 1 frame buttons move the readout by exactly one frame, about 33 ms."
      >
        <line className="fx-flow" x1="40" y1="70" x2="720" y2="70" />
        <g className="fx-box">
          <rect x="70" y="40" width="150" height="60" rx="10" />
          <text className="fx-sub" x="145" y="64" textAnchor="middle">frame 125</text>
          <text className="fx-mono" x="145" y="88" textAnchor="middle">4.166 s</text>
        </g>
        <g className="fx-accent">
          <rect x="310" y="40" width="150" height="60" rx="10" />
          <text className="fx-sub fx-accent-text" x="385" y="64" textAnchor="middle">your timecode</text>
          <text className="fx-mono fx-accent-text" x="385" y="88" textAnchor="middle">between frames</text>
        </g>
        <g className="fx-box">
          <rect x="550" y="40" width="150" height="60" rx="10" />
          <text className="fx-sub" x="625" y="64" textAnchor="middle">frame 126</text>
          <text className="fx-mono" x="625" y="88" textAnchor="middle">4.200 s</text>
        </g>
        <g className="fx-flow">
          <line x1="228" y1="70" x2="300" y2="70" />
          <polygon points="300,64 312,70 300,76" />
          <line x1="470" y1="70" x2="540" y2="70" />
          <polygon points="540,64 552,70 540,76" />
        </g>
        <text className="fx-sub" x="385" y="126" textAnchor="middle">◀ 1 frame / 1 frame ▶ moves the readout by exactly one frame</text>
      </svg>
      <figcaption>One press, one frame: the step buttons decode the neighbouring frame so the saved picture is the one you meant.</figcaption>
    </figure>
  );
}

function BatchZipFigure() {
  return (
    <figure className="ss-figure">
      <svg
        viewBox="0 0 760 140"
        role="img"
        aria-label="Paste 1.5, 12 and 30.25, one per line, and the batch panel extracts each frame at native resolution and downloads one ZIP in playback order."
      >
        <rect className="fx-box" x="10" y="40" width="180" height="60" rx="10" />
        <text className="fx-sub" x="100" y="64" textAnchor="middle">Pasted timestamps</text>
        <text className="fx-mono" x="100" y="88" textAnchor="middle">1.5 · 12 · 30.25</text>
        <g className="fx-flow">
          <line x1="198" y1="70" x2="256" y2="70" />
          <polygon points="256,64 270,70 256,76" />
        </g>
        <rect className="fx-accent" x="278" y="40" width="200" height="60" rx="10" />
        <text className="fx-sub fx-accent-text" x="378" y="64" textAnchor="middle">Each frame extracted</text>
        <text className="fx-mono fx-accent-text" x="378" y="88" textAnchor="middle">native resolution</text>
        <g className="fx-flow">
          <line x1="486" y1="70" x2="544" y2="70" />
          <polygon points="544,64 558,70 544,76" />
        </g>
        <rect className="fx-box" x="566" y="40" width="184" height="60" rx="10" />
        <text className="fx-sub" x="658" y="64" textAnchor="middle">One download</text>
        <text className="fx-mono" x="658" y="88" textAnchor="middle">ZIP, playback order</text>
        <text className="fx-sub" x="380" y="126" textAnchor="middle">One timestamp per line; fixed intervals and fixed counts work the same way</text>
      </svg>
      <figcaption>Several moments, one video, one ZIP: paste the timestamps and every frame comes back at the video&apos;s own size.</figcaption>
    </figure>
  );
}

function ConversionTable() {
  return (
    <div className="ss-scroll ss-quick-table">
      <table>
        <caption>Frame number ↔ time, worked out both ways</caption>
        <tbody>
          <tr>
            <th scope="row">Frame 126 at 30 fps</th>
            <td>126 ÷ 30 = 4.200 s (00:00:04.200)</td>
          </tr>
          <tr>
            <th scope="row">Frame 100 at 25 fps</th>
            <td>100 ÷ 25 = 4.000 s</td>
          </tr>
          <tr>
            <th scope="row">Frame 300 at 60 fps</th>
            <td>300 ÷ 60 = 5.000 s</td>
          </tr>
          <tr>
            <th scope="row">Any time ↔ frame</th>
            <td>frame number = time × frame rate — 4.200 s × 30 fps = frame 126</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function TimestampFormatTable() {
  return (
    <div className="ss-scroll ss-quick-table">
      <table>
        <caption>What the timestamp field accepts</caption>
        <tbody>
          <tr>
            <th scope="row">Plain seconds</th>
            <td>4.2 or 4.200 — milliseconds are optional.</td>
          </tr>
          <tr>
            <th scope="row">Minutes:seconds</th>
            <td>4:17.500</td>
          </tr>
          <tr>
            <th scope="row">Full timecode</th>
            <td>00:04:17.500 — hours:minutes:seconds.milliseconds.</td>
          </tr>
          <tr>
            <th scope="row">Comma decimal</th>
            <td>00:04:17,500 — a comma works in place of the dot.</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export default function HomePage({ route, content, config }: import("@/components/native/registry").NativeRouteProps) {
  const c = content as unknown as {
    title: string;
    description: string;
    h1: string;
    heroText: string;
    handoff?: string;
    ctas: Array<{ label: string; href: string; primary?: boolean }>;
    sections: Section[];
    faq: Array<{ question: string; answer: string }>;
  };
  const t = uiStringsFor(config.language);
  const primaryCta = c.ctas.find((cta) => cta.primary) ?? c.ctas[0];
  const secondaryCta = c.ctas.find((cta) => cta !== primaryCta);
  return (
    <div className="wrap">
      <SiteHeader config={siteConfig} currentPath={route.path} />
      <main id="main">
        <FrameTool t={t} heading={c.h1} intro={c.heroText} />

        <div className="ss-body">
          {c.handoff ? (
            <p className="ss-sec-lede ss-handoff">
              <a href="#tool">{c.handoff}</a>
            </p>
          ) : null}
          {c.sections.map((s) => (
            <section key={s.id} id={s.id} className="ss-sec" aria-labelledby={`${s.id}-h`}>
              <h2 id={`${s.id}-h`}>{s.title}</h2>
              {s.body ? <p className="ss-sec-lede"><InlineText text={s.body} /></p> : null}
              {s.id === "formats" ? <FormatsTable /> : null}
              {s.id === "worked-example" ? <WorkedExampleTable /> : null}
              {s.id === "how-it-works" ? <PipelineFigure /> : null}
              {s.id === "ai-direct-answer" ? <AnswerFigure /> : null}
              {s.id === "timestamp-frame-conversion" ? <ConversionTable /> : null}
              {s.id === "timestamp-formats" ? <TimestampFormatTable /> : null}
              {s.id === "frame-stepping" ? <FrameSteppingFigure /> : null}
              {s.id === "batch-zip" ? <BatchZipFigure /> : null}
              {s.steps ? (
                <ol className="ss-list-steps">
                  {s.steps.map((st) => (
                    <li key={st.title}>
                      <div>
                        <h3>{st.title}</h3>
                        <p><InlineText text={st.body} /></p>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : null}
              {s.id === "limitations" && s.items ? (
                <LimitsTable items={s.items} />
              ) : s.items ? (
                <div className="ss-sec-grid">
                  {s.items.map((it) => (
                    <div key={it.title} className="ss-cell">
                      <h3>{it.title}</h3>
                      <p><InlineText text={it.body} /></p>
                    </div>
                  ))}
                </div>
              ) : null}
              {s.id === "privacy" ? <PrivacyFigure /> : null}
              {s.id === "faq" && c.faq?.length ? (
                <div className="ss-faq">
                  {c.faq.map((qa) => (
                    <details key={qa.question} className="ss-faq-item">
                      <summary>{qa.question}</summary>
                      <p><InlineText text={qa.answer} /></p>
                    </details>
                  ))}
                </div>
              ) : null}
            </section>
          ))}

          <div className="ss-end">
            <a className="ss-primary" href="#tool">{primaryCta.label}</a>
            {secondaryCta ? (
              <Link className="quiet-link" href={secondaryCta.href}>{secondaryCta.label}</Link>
            ) : null}
            {route.lastModified ? (
              <span className="ss-updated">Last updated {formatDate(route.lastModified)}</span>
            ) : null}
          </div>
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </div>
  );
}
