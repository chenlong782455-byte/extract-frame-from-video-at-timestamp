import { siteConfig } from "@/lib/site-config";
import Link from "next/link";
import type { ReactNode } from "react";
import { Section } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";

/** The copy's [text](href) links and **bold** phrases, in order. */
function InlineRich({ text }: { text: string }): ReactNode {
  const parts = text.split(/(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((part, i) => {
        const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (link) {
          const href = link[2];
          return href.startsWith("/") ? (
            <Link key={i} href={href}>{link[1]}</Link>
          ) : (
            <a key={i} href={href} target="_blank" rel="noopener noreferrer">{link[1]}</a>
          );
        }
        const bold = part.match(/^\*\*([^*]+)\*\*$/);
        if (bold) return <strong key={i}>{bold[1]}</strong>;
        return part ? <span key={i}>{part}</span> : null;
      })}
    </>
  );
}

/** Bodies carry blank-line paragraph breaks; one prose paragraph each. */
function Body({ text }: { text: string }): ReactNode {
  return (
    <>
      {text
        .split(/\n\n+/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p, i) => (
          <p key={i} className="prose">
            <InlineRich text={p} />
          </p>
        ))}
    </>
  );
}

type Item = { title: string; body: string };
type Faq = { question: string; answer: string };

export default function VideoScreenshotPage({
  route,
  content,
}: import("@/components/native/registry").NativeRouteProps) {
  const c = content as unknown as {
    h1: string;
    heroText: string;
    ctas?: { label: string; href: string; primary?: boolean }[];
    sections: Array<{ id: string; title: string; body: string; items?: Item[] }>;
    faqTitle?: string;
    faq: Faq[];
  };
  const primaryCta = c.ctas?.find((cta) => cta.primary) ?? c.ctas?.[0];
  return (
    <div className="wrap">
      <SiteHeader config={siteConfig} currentPath={route.path} />
      <main id="main">
        <article className="guide">
          <header className="page-head">
            <h1>{c.h1}</h1>
            <p className="lede">{c.heroText}</p>
            {primaryCta ? (
              <p className="cta-inline">
                <Link className="ss-primary" href={primaryCta.href}>
                  {primaryCta.label}
                </Link>
              </p>
            ) : null}
          </header>

          {c.sections.map((s) => {
            const list = s.items?.length ? (
              <ul className="itemlist">
                {s.items.map((it) => (
                  <li key={it.title}>
                    <h3>{it.title}</h3>
                    <p className="prose">
                      <InlineRich text={it.body} />
                    </p>
                  </li>
                ))}
              </ul>
            ) : undefined;
            // Same paired-aside rule as the sibling guide pages: a short body
            // leads and the list spans the full reading column below it; a
            // body long enough to hold its own column pairs with the list.
            const pairedAside = list && (s.body?.length ?? 0) > 320 ? list : undefined;
            return (
              <Section key={s.id} id={s.id} title={s.title} aside={pairedAside}>
                {s.body ? <Body text={s.body} /> : null}
                {list && !pairedAside ? list : null}
              </Section>
            );
          })}


          {c.faq?.length ? (
            <Section id="faq" title={c.faqTitle ?? "Frequently asked questions"}>
              <dl className="faq">
                {c.faq.map((f) => (
                  <div key={f.question}>
                    <dt>{f.question}</dt>
                    <dd>
                      <InlineRich text={f.answer} />
                    </dd>
                  </div>
                ))}
              </dl>
            </Section>
          ) : null}

          {primaryCta ? (
            <p className="cta-inline">
              <Link className="ss-primary" href={primaryCta.href}>{primaryCta.label}</Link>
            </p>
          ) : null}
        </article>
      </main>
      <SiteFooter config={siteConfig} />
    </div>
  );
}
