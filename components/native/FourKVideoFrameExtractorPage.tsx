import { siteConfig } from "@/lib/site-config";
import Link from "next/link";
import type { ReactNode } from "react";
import { Section } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import FrameTool from "./FrameTool";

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

/** /4k-video-frame-extractor/ — the site's one local frame extractor, presented
    for the 4K use case. Same chrome, type and section family as the other tool
    pages: the tool is the hero (its #tool anchor is what the copy's CTAs and the
    closing action point at), and the frozen copy reads below it. */
export default function FourKVideoFrameExtractorPage({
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
  const t = uiStringsFor(siteConfig.language);
  const primaryCta = c.ctas?.find((cta) => cta.primary) ?? c.ctas?.[0];
  return (
    <div className="wrap">
      <SiteHeader config={siteConfig} currentPath={route.path} />
      <main id="main">
        <FrameTool t={t} heading={c.h1} intro={c.heroText} />
        {c.sections.map((s) => {
          const list = s.items?.length ? (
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
          // Same pairing rule as the guide pages: a body long enough to hold
          // its own column takes the list beside it; a short body leads and
          // the list spans the full reading column below it.
          const pairedAside = list && (s.body?.length ?? 0) > 320 ? list : undefined;
          return (
            <Section key={s.id} id={s.id} title={s.title} aside={pairedAside}>
              {s.body ? (
                <p className="prose">
                  <InlineText text={s.body} />
                </p>
              ) : null}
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
                    <InlineText text={f.answer} />
                  </dd>
                </div>
              ))}
            </dl>
          </Section>
        ) : null}
        {primaryCta ? (
          <div className="ss-container ss-end">
            <Link className="ss-primary" href={primaryCta.href}>
              {primaryCta.label}
            </Link>
          </div>
        ) : null}
      </main>
      <SiteFooter config={siteConfig} />
    </div>
  );
}
