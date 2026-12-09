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
  };
}): ReactNode {
  const c = content;
  const primaryCta = c.ctas?.find((cta) => cta.primary);
  return (
    <>
      <header className="page-head">
        <h1>{c.h1}</h1>
        <p className="lede">{c.heroText}</p>
      </header>
      {c.sections.map((s) => (
        <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`}>
          <h2 id={`${s.id}-h`}>{s.title}</h2>
          {s.body ? (
            <p className="prose" style={{ maxWidth: "70ch" }}>
              <InlineText text={s.body} />
            </p>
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
        </section>
      ))}
      {primaryCta ? (
        <p className="cta-inline" style={{ marginTop: "clamp(24px, 4vw, 40px)" }}>
          <Link className="btn-secondary" href={primaryCta.href}>{primaryCta.label}</Link>
        </p>
      ) : null}
    </>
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
