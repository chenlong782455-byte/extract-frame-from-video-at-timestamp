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

export default function HomePage({ route, content, config }: import("@/components/native/registry").NativeRouteProps) {
  const c = content as unknown as {
    title: string;
    description: string;
    h1: string;
    heroText: string;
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
          {c.sections.map((s) => (
            <section key={s.id} id={s.id} className="ss-sec" aria-labelledby={`${s.id}-h`}>
              <h2 id={`${s.id}-h`}>{s.title}</h2>
              {s.body ? <p className="ss-sec-lede"><InlineText text={s.body} /></p> : null}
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
              {s.items ? (
                <div className="ss-sec-grid">
                  {s.items.map((it) => (
                    <div key={it.title} className="ss-cell">
                      <h3>{it.title}</h3>
                      <p><InlineText text={it.body} /></p>
                    </div>
                  ))}
                </div>
              ) : null}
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
          </div>
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </div>
  );
}
