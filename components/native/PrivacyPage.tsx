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

export function LegalPageBody({
  content,
}: {
  content: {
    h1: string;
    heroText: string;
    ctas?: { label: string; href: string; primary?: boolean }[];
    sections: Array<{
      id: string;
      title: string;
      body: string;
      items?: { title: string; body: string }[];
    }>;
    faq?: { question: string; answer: string }[];
  };
}): ReactNode {
  const c = content;
  const primaryCta = c.ctas?.find((cta) => cta.primary);
  const secondaryCta = c.ctas?.find((cta) => !cta.primary);
  return (
    <div className="ss-doc">
      <header className="ss-doc-head">
        <h1>{c.h1}</h1>
        <p className="ss-doc-lede">{c.heroText}</p>
      </header>
      {c.sections.map((s) => (
        <section key={s.id} id={s.id} className="ss-sec" aria-labelledby={`${s.id}-h`}>
          <h2 id={`${s.id}-h`}>{s.title}</h2>
          {s.body ? (
            <p className="ss-doc-prose">
              <InlineText text={s.body} />
            </p>
          ) : null}
          {s.items?.length ? (
            <div className="ss-sec-grid">
              {s.items.map((it) => (
                <div key={it.title} className="ss-cell">
                  <h3>{it.title}</h3>
                  <p className="ss-doc-prose">
                    <InlineText text={it.body} />
                  </p>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ))}
      {c.faq?.length ? (
        <section className="ss-sec" aria-label="Frequently asked questions">
          {c.faq.map((qa) => (
            <details key={qa.question} className="ss-faq-item">
              <summary>{qa.question}</summary>
              <p className="ss-doc-prose">
                <InlineText text={qa.answer} />
              </p>
            </details>
          ))}
        </section>
      ) : null}
      {primaryCta || secondaryCta ? (
        <div className="ss-end">
          {primaryCta ? (
            <Link className="ss-primary" href={primaryCta.href}>
              {primaryCta.label}
            </Link>
          ) : null}
          {secondaryCta ? (
            <Link className="quiet-link" href={secondaryCta.href}>
              {secondaryCta.label}
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default function PrivacyPage({
  route,
  content,
}: import("@/components/native/registry").NativeRouteProps) {
  const c = content as unknown as Parameters<typeof LegalPageBody>[0]["content"];
  return (
    <div className="wrap">
      <SiteHeader config={siteConfig} currentPath={route.path} />
      <main id="main">
        <LegalPageBody content={c} />
      </main>
      <SiteFooter config={siteConfig} />
    </div>
  );
}
