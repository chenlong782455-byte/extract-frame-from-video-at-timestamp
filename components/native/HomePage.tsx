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

/** The last-updated date in the page language. */
function formatDate(iso: string, language: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(language, { year: "numeric", month: "long", day: "numeric" }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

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
        <caption>Enter 4.200 s → the readout for frame 126 at 30 fps</caption>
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
              {s.id === "how-it-works" ? <PipelineFigure /> : null}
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

          {route.lastModified ? (
            <p className="ss-updated">
              Last updated{" "}
              <time dateTime={route.lastModified}>
                {formatDate(route.lastModified, config.language)}
              </time>
            </p>
          ) : null}

          <div className="ss-end">
            <a className="ss-primary" href="#tool">{primaryCta.label}</a>
            {secondaryCta ? (
              <Link className="quiet-link" href={secondaryCta.href}>{secondaryCta.label}</Link>
            ) : null}
          </div>
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </div>
  );
}
