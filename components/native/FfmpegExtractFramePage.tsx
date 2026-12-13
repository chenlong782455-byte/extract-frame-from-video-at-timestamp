import { siteConfig } from "@/lib/site-config";
import Link from "next/link";
import type { ReactNode } from "react";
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
            <p key={i} className="prose" style={{ maxWidth: "70ch" }}>
              <InlineText text={chunk.trim()} />
            </p>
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
          </header>

          {c.sections.map((s, si) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`}>
              <h2 id={`${s.id}-h`}>{s.title}</h2>
              {s.body ? <BodyWithCode text={s.body} /> : null}
              {s.steps?.length ? (
                <ol className="steps">
                  {s.steps.map((st) => (
                    <li key={st.title}>
                      <h3>{st.title}</h3>
                      <p className="prose" style={{ maxWidth: "65ch" }}>
                        <InlineText text={st.body} />
                      </p>
                    </li>
                  ))}
                </ol>
              ) : null}
              {s.items?.length ? (
                <ul className="itemlist">
                  {s.items.map((it) => (
                    <li key={it.title}>
                      <h3>{it.title}</h3>
                      <p className="prose" style={{ maxWidth: "65ch" }}>
                        <InlineText text={it.body} />
                      </p>
                    </li>
                  ))}
                </ul>
              ) : null}
              {s.table ? (
                <>
                  <div className="tablewrap">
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
                  </div>
                  {s.table.lastCheckedAt ? (
                    <p className="smallprint">
                      Examples verified with FFmpeg{" "}
                      <time dateTime={s.table.lastCheckedAt}>{s.table.lastCheckedAt}</time>.
                    </p>
                  ) : null}
                </>
              ) : null}
              {si === 1 && c.ctas?.some((cta) => cta.primary) ? (
                <p className="cta-inline">
                  <Link className="btn-primary" href={c.ctas.find((cta) => cta.primary)?.href ?? "/"}>
                    {c.ctas.find((cta) => cta.primary)?.label}
                  </Link>
                </p>
              ) : null}
            </section>
          ))}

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
        </article>
      </main>
      <SiteFooter config={siteConfig} />
    </div>
  );
}
