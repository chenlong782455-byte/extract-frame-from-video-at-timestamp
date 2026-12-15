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

export default function ExtractFramesGuidePage({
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
    }>;
    faq: Faq[];
  };
  const primaryCta = c.ctas?.find((cta) => cta.primary);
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

          {c.sections.map((s) => (
            <Section
              key={s.id}
              id={s.id}
              title={s.title}
              aside={
                s.items?.length ? (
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
                ) : undefined
              }
            >
              {s.body ? (
                <p className="prose">
                  <InlineText text={s.body} />
                </p>
              ) : null}
            </Section>
          ))}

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
