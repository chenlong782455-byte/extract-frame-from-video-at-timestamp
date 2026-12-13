import { siteConfig } from "@/lib/site-config";
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import FrameTool from "./FrameTool";
import LyricVideoTool from "./LyricVideoTool";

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

function ItemList({ items, ordered }: { items: Item[]; ordered?: boolean }) {
  const Tag = ordered ? "ol" : "ul";
  return (
    <Tag className="feature-list">
      {items.map((it) => (
        <li key={it.title}>
          <h3>{it.title}</h3>
          <p><InlineText text={it.body} /></p>
        </li>
      ))}
    </Tag>
  );
}

function Section({ id, title, body, items }: { id: string; title: string; body: string; items?: Item[] }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>{title}</h2>
      {body ? (
        <p className="section-body"><InlineText text={body} /></p>
      ) : null}
      {items ? <ItemList items={items} ordered={id === "how-it-works"} /> : null}
    </section>
  );
}

export default function HomePage({ route, content, config }: import("@/components/native/registry").NativeRouteProps) {
  const c = content as unknown as {
    title: string;
    description: string;
    h1: string;
    lede: string;
    privacyLine: string;
    sections: Array<{ id: string; title: string; body: string; items?: Item[] }>;
  };
  const t = uiStringsFor(config.language);
  return (
    <div className="wrap">
      <SiteHeader config={siteConfig} currentPath={route.path} />
      <main id="main">
        <div className="console">
          <div className="rail">
            <h1>{c.h1}</h1>
            <p className="lede">{c.lede}</p>
            <p className="privacy">{c.privacyLine}</p>
          </div>
          <FrameTool t={t} />
        </div>

        {c.sections.map((s) => (
          <Section key={s.id} id={s.id} title={s.title} body={s.body} items={s.items} />
        ))}

        <section id="lyric-maker" aria-labelledby="lyric-maker-h">
          <h2 id="lyric-maker-h">{t.lyricSectionTitle}</h2>
          <p className="section-body">{t.lyricSectionLede}</p>
          <LyricVideoTool t={t} />
          <p className="quiet-row" style={{ marginTop: 14 }}>
            <a href="#tool">Back to the frame extractor</a>
          </p>
        </section>
      </main>
      <SiteFooter config={siteConfig} />
    </div>
  );
}
