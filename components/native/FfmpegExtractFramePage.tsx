import { siteConfig } from "@/lib/site-config";
import Link from "next/link";
import type { ReactNode } from "react";
import { Section } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";

function InlineText({ text }: { text: string }): ReactNode {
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
type Faq = { question: string; answer: string };

/** The console's two lines worth reading, mapped to the readouts they carry
    (same code-drawn .ss-figure family as the homepage and lyric pages). */
function OutputReadoutFigure() {
  return (
    <figure className="ss-figure">
      <svg
        viewBox="0 0 760 170"
        role="img"
        aria-label="ffmpeg's output mapped to two readouts: the Stream line's 3840x2160 means grab.png is a 3840×2160 PNG, the video's own size; the progress line's time=00:04:17.52 is the frame's true timestamp, which the filename should carry."
      >
        <rect className="fx-box" x="10" y="14" width="298" height="56" rx="10" />
        <text className="fx-mono" x="26" y="38">Stream #0:0 … yuv420p,</text>
        <text className="fx-mono" x="26" y="58">3840x2160 … 30 fps</text>
        <g className="fx-flow">
          <line x1="316" y1="42" x2="366" y2="42" />
          <polygon points="366,36 380,42 366,48" />
        </g>
        <rect className="fx-accent" x="388" y="14" width="362" height="56" rx="10" />
        <text x="569" y="38" textAnchor="middle">grab.png is 3840×2160</text>
        <text className="fx-sub" x="569" y="58" textAnchor="middle">the video&apos;s own size, not a scaled preview</text>
        <rect className="fx-box" x="10" y="100" width="298" height="56" rx="10" />
        <text className="fx-mono" x="26" y="124">frame= 1 … Lsize= 6231kB</text>
        <text className="fx-mono" x="26" y="144">time=00:04:17.52</text>
        <g className="fx-flow">
          <line x1="316" y1="128" x2="366" y2="128" />
          <polygon points="366,122 380,128 366,134" />
        </g>
        <rect className="fx-accent" x="388" y="100" width="362" height="56" rx="10" />
        <text x="569" y="124" textAnchor="middle">the frame&apos;s true timestamp</text>
        <text className="fx-sub" x="569" y="144" textAnchor="middle">name the file from it: grab_00-04-17.520.png</text>
      </svg>
      <figcaption>
        The two lines worth reading: the Stream line hands you the resolution, the progress line hands
        you the frame&apos;s true time — everything else on the console is housekeeping.
      </figcaption>
    </figure>
  );
}

/** Renders ``` fenced blocks inside a section body as <pre><code>. */
function BodyWithCode({ text }: { text: string }): ReactNode {
  const chunks = text.split(/```/);
  return (
    <>
      {chunks.map((chunk, i) =>
        i % 2 === 1 ? (
          <pre key={i} className="codeblock">
            <code>{chunk.replace(/^\w*\n/, "").trimEnd()}</code>
          </pre>
        ) : (
          chunk.trim() ? (
            chunk.includes("[figure:output]") ? (
              chunk
                .split(/\s*\[figure:output\]\s*/)
                .flatMap((piece, j) => {
                  const nodes: ReactNode[] = [];
                  if (j > 0) nodes.push(<OutputReadoutFigure key={`${i}-fig`} />);
                  if (piece.trim()) {
                    nodes.push(
                      <p key={`${i}-p${j}`} className="prose">
                        <InlineText text={piece.trim()} />
                      </p>
                    );
                  }
                  return nodes;
                })
            ) : (
              <p key={i} className="prose">
                <InlineText text={chunk.trim()} />
              </p>
            )
          ) : null
        )
      )}
    </>
  );
}

export default function FfmpegExtractFramePage({
  route,
  content,
}: import("@/components/native/registry").NativeRouteProps) {
  const c = content as unknown as {
    h1: string;
    heroText: string;
    ctas?: { label: string; href: string; primary?: boolean }[];
    sections: Array<{
      id: string;
      title: string;
      body: string;
      items?: Item[];
      steps?: Item[];
      table?: {
        caption: string;
        columns: string[];
        rows: { cells: string[] }[];
        lastCheckedAt?: string;
      };
    }>;
    faq: Faq[];
  };
  return (
    <div className="wrap">
      <SiteHeader config={siteConfig} currentPath={route.path} />
      <main id="main">
        <article className="guide">
          <header className="page-head">
            <h1>{c.h1}</h1>
            <p className="lede">{c.heroText}</p>
            {c.ctas?.some((cta) => cta.primary) ? (
              <p className="cta-inline">
                <Link className="ss-primary" href={c.ctas.find((cta) => cta.primary)?.href ?? "/"}>
                  {c.ctas.find((cta) => cta.primary)?.label}
                </Link>
              </p>
            ) : null}
          </header>

          {c.sections.map((s) => {
            const list = s.steps?.length ? (
              <ol className="steps">
                {s.steps.map((st) => (
                  <li key={st.title}>
                    <h3>{st.title}</h3>
                    <p className="prose">
                      <InlineText text={st.body} />
                    </p>
                  </li>
                ))}
              </ol>
            ) : s.items?.length ? (
              <ul className="itemlist">
                {s.items.map((it) => (
                  <li key={it.title}>
                    <h3>{it.title}</h3>
                    <p className="prose">
                      <InlineText text={it.body} />
                    </p>
                  </li>
                ))}
              </ul>
            ) : undefined;
            // A short body beside a tall list leaves an empty column: only pair
            // an aside with a body long enough to hold its own column; a short
            // body leads, the list spans the full reading column below it.
            const pairedAside = list && (s.body?.length ?? 0) > 320 ? list : undefined;
            return (
              <Section key={s.id} id={s.id} title={s.title} aside={pairedAside}>
                {s.body ? <BodyWithCode text={s.body} /> : null}
                {list && !pairedAside ? list : null}
                {s.table ? (
                  <table>
                      <caption>{s.table.caption}</caption>
                      <thead>
                        <tr>
                          {s.table.columns.map((col) => (
                            <th key={col} scope="col">{col}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {s.table.rows.map((r) => (
                          <tr key={r.cells[0]}>
                            {r.cells.map((cell, i) =>
                              i === 0 ? <th key={i} scope="row">{cell}</th> : <td key={i}>{cell}</td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                  </table>
                ) : null}
                {s.table?.lastCheckedAt ? (
                  <p className="smallprint">
                    Examples verified with FFmpeg{" "}
                    <time dateTime={s.table.lastCheckedAt}>{s.table.lastCheckedAt}</time>.
                  </p>
                ) : null}
              </Section>
            );
          })}


          {c.faq?.length ? (
            <Section id="faq" title="Frequently asked questions">
              <dl className="faq">
                {c.faq.map((f) => (
                  <div key={f.question}>
                    <dt>{f.question}</dt>
                    <dd><InlineText text={f.answer} /></dd>
                  </div>
                ))}
              </dl>
            </Section>
          ) : null}
        </article>
      </main>
      <SiteFooter config={siteConfig} />
    </div>
  );
}
