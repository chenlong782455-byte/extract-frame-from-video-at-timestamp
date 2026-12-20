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

/**
 * Bodies carry blank-line paragraph breaks; "- " lines render as a bulleted
 * list so a long paragraph can be given a scannable structure. Returned flat
 * (not as one fragment) so Section sees real p/ul children and can centre a
 * prose-only section on the reading measure.
 */
function Body({ text }: { text: string }): ReactNode {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length) {
      const items = bullets;
      bullets = [];
      blocks.push(
        <ul key={`ul-${blocks.length}`} className="prose-list">
          {items.map((b, i) => (
            <li key={i}>
              <span><InlineRich text={b} /></span>
            </li>
          ))}
        </ul>,
      );
    }
  };
  for (const para of text.split(/\n\n+/)) {
    const lines = para.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length > 0 && lines.every((l) => l.startsWith("- "))) {
      bullets = lines.map((l) => l.slice(2));
      flush();
    } else {
      flush();
      const t = para.trim();
      if (t) blocks.push(<p key={`p-${blocks.length}`} className="prose"><InlineRich text={t} /></p>);
    }
  }
  flush();
  return blocks;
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
          <header className="page-head" id="capture-your-frame">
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
                {s.body ? Body({ text: s.body }) : null}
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
