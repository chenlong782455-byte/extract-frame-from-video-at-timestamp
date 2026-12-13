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

export default function AboutPage({
  route,
  content,
}: import("@/components/native/registry").NativeRouteProps) {
  const c = content as unknown as {
    h1: string;
    heroText: string;
    ctas?: { label: string; href: string; primary?: boolean }[];
    sections: Array<{ id: string; title: string; body: string }>;
  };
  const primaryCta = c.ctas?.find((cta) => cta.primary);
  return (
    <div className="wrap">
      <SiteHeader config={siteConfig} currentPath={route.path} />
      <main id="main">
        <div className="page-head">
          <h1>{c.h1}</h1>
          <p className="lede"><InlineText text={c.heroText} /></p>
        </div>

        <div className="about-grid">
          <div className="about-body">
            {c.sections.map((s) => (
              <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`}>
                <h2 id={`${s.id}-h`}>{s.title}</h2>
                <p className="prose" style={{ maxWidth: "68ch" }}>
                  <InlineText text={s.body} />
                </p>
              </section>
            ))}
          </div>
          <aside className="about-aside" aria-label="Try the tools">
            <div className="aside-card">
              <p className="aside-kicker">The tools</p>
              <ul>
                <li><Link href="/">Extract a frame at a timestamp</Link></li>
                <li><Link href="/lyric-video-maker/">Make a lyric video</Link></li>
              </ul>
              {primaryCta ? (
                <Link className="btn-primary" href={primaryCta.href}>{primaryCta.label}</Link>
              ) : null}
            </div>
          </aside>
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </div>
  );
}
