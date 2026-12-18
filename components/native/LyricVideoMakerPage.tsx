import { siteConfig } from "@/lib/site-config";
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import LyricVideoTool from "./LyricVideoTool";

/** Renders the copy's [text](href) links and plain text, in order. */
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

/** Same code-drawn figure family as the homepage's pipeline figure (shared .ss-figure kit). */
function LyricPipelineFigure() {
  return (
    <figure className="ss-figure">
      <svg
        viewBox="0 0 760 150"
        role="img"
        aria-label="Your pasted lyrics, the tap that records each line's start time over the song, and the finished MP4 — rendered in your browser with no watermark."
      >
        <rect className="fx-box" x="10" y="40" width="170" height="70" rx="10" />
        <text x="95" y="70" textAnchor="middle">Your lyrics</text>
        <text className="fx-sub" x="95" y="92" textAnchor="middle">pasted, blank lines skipped</text>
        <g className="fx-flow">
          <line x1="188" y1="75" x2="246" y2="75" />
          <polygon points="246,69 260,75 246,81" />
        </g>
        <rect className="fx-accent" x="268" y="40" width="190" height="70" rx="10" />
        <text className="fx-sub" x="363" y="66" textAnchor="middle">Tap each line&apos;s start</text>
        <text className="fx-mono fx-accent-text" x="363" y="94" textAnchor="middle">00:01:04.320</text>
        <g className="fx-flow">
          <line x1="466" y1="75" x2="524" y2="75" />
          <polygon points="524,69 538,75 524,81" />
        </g>
        <rect className="fx-box" x="546" y="40" width="204" height="70" rx="10" />
        <text x="648" y="70" textAnchor="middle">The lyric video</text>
        <text className="fx-sub" x="648" y="92" textAnchor="middle">MP4 · no watermark, on this device</text>
      </svg>
      <figcaption>
        Paste the lines, tap each one&apos;s start time over the song, and the finished MP4 downloads
        from your browser — no watermark, nothing uploaded.
      </figcaption>
    </figure>
  );
}

type Step = { title: string; body: string };
type Faq = { question: string; answer: string };

export default function LyricVideoMakerPage({
  route,
  content,
  config,
}: import("@/components/native/registry").NativeRouteProps) {
  const c = content as unknown as {
    title: string;
    description: string;
    h1: string;
    heroText: string;
    ctas?: { label: string; href: string; primary?: boolean }[];
    sections: Array<{ id: string; title: string; body: string; items?: Step[]; steps?: Step[]; table?: boolean; caption?: string }>;
    faq: Faq[];
  };
  const t = uiStringsFor(config.language);
  return (
    <div className="wrap">
      <SiteHeader config={siteConfig} currentPath={route.path} />
      <main id="main">
        {/* first screen: the headline, then the tool, on one screen;
            the lede and the cross-links sit under the tool (P19) */}
        <div className="page-head">
          <h1>{c.h1}</h1>
        </div>

        <section id="lyric-tool" aria-labelledby="lyric-tool-h">
          <h2 id="lyric-tool-h" className="sr-only">Lyric video maker</h2>
          <LyricVideoTool t={t} />
        </section>

        <div className="page-head">
          <p className="lede">{c.heroText}</p>
          {c.ctas?.length ? (
            <p className="quiet-row" style={{ marginTop: 14 }}>
              {c.ctas.map((cta, i) => (
                <span key={cta.href}>
                  {i > 0 ? <span aria-hidden="true"> · </span> : null}
                  <Link href={cta.href}>{cta.label}</Link>
                </span>
              ))}
            </p>
          ) : null}
        </div>

        {c.sections.map((s) => {
          const steps = s.steps ?? s.items;
          return (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className={s.id === "who-its-for" ? "ss-lines" : undefined}>
              <h2 id={`${s.id}-h`}>{s.title}</h2>
              {s.body ? (
                <p className="section-body prose">
                  <InlineText text={s.body} />
                </p>
              ) : null}
              {s.id === "how-it-works" ? <LyricPipelineFigure /> : null}
              {(s.id === "details" || s.table) && steps?.length ? (
                <div className="ss-scroll ss-quick-table">
                  <table>
                    {s.caption || s.id === "details" ? <caption>{s.caption ?? "What you get, at a glance"}</caption> : null}
                    <tbody>
                      {steps.map((it) => (
                        <tr key={it.title}>
                          <th scope="row">{it.title}</th>
                          <td><InlineText text={it.body} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : steps?.length ? (
                <ol className="steps" style={{ listStyle: s.steps ? undefined : "none" }}>
                  {steps.map((it) => (
                    <li key={it.title}>
                      <h3>{it.title}</h3>
                      <p><InlineText text={it.body} /></p>
                    </li>
                  ))}
                </ol>
              ) : null}
            </section>
          );
        })}

        {c.faq?.length ? (
          <section id="faq" aria-labelledby="faq-h">
            <h2 id="faq-h">Frequently asked questions</h2>
            <dl className="faq">
              {c.faq.map((f) => (
                <div key={f.question}>
                  <dt>{f.question}</dt>
                  <dd><InlineText text={f.answer} /></dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}
      </main>
      <SiteFooter config={siteConfig} />
    </div>
  );
}
