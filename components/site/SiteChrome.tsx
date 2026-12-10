"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "@/lib/site-config";
import { recordSiteEvent, installShipsiteFunnel } from "@/lib/site-events";

/**
 * The site's chrome: header and footer, drawn from the approved home comp
 * (amber cutting room) and the site config passed by each page as `config`.
 * A client component so aria-current tracks the real route via usePathname.
 * The phone menu is a <details> drawer.
 */

const guides = [
  { label: "FFmpeg guide", href: "/ffmpeg-extract-frame/" },
  { label: "About", href: "/about/" },
];

export function SiteHeader({ config, currentPath }: { config: SiteConfig; currentPath?: string }) {
  const pathname = usePathname();
  const current = currentPath ?? pathname;
  const nav = config.nav;
  // First-party measurement: one page_view per route, price_view on the
  // pricing pages. The helper forwards each to Clarity as a funnel step.
  useEffect(() => {
    // The selling funnel's one delegate: reads the data-shipsite-paywall and
    // data-shipsite-cta marks and reports paywall_shown and cta_click through
    // the same helper (installed once; it guards itself per page load).
    installShipsiteFunnel((name, props) => recordSiteEvent(name, props));
    const path = typeof current === "string" ? current : "";
    if (!path || !path.startsWith("/")) return;
    recordSiteEvent("page_view", { path });
    if (path.startsWith("/pricing")) recordSiteEvent("price_view", { path });
  }, [current]);
  return (
    <header className="site-header">
      <div className="wrap site-header-row">
        <div className="row" style={{ position: "relative" }}>
          <Link href="/" className="brand">
            {config.brandLogo ? (
              <img src={config.brandLogo} alt="" width={28} height={28} className="brand-logo" />
            ) : null}
            <strong>Frame from Video</strong>
          </Link>
          <nav className="site-nav" aria-label="Main">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={current === item.href ? "page" : undefined}
              >
                {item.label}
              </Link>
            ))}
            <details className="chrome-group">
              <summary className="site-nav summary-btn">Guides</summary>
              <div className="drawer" style={{ position: "absolute", top: "calc(100% + 6px)", left: "auto", right: 0 }}>
                {guides.map((g) => (
                  <Link key={g.href} href={g.href} aria-current={current === g.href ? "page" : undefined}>
                    {g.label}
                  </Link>
                ))}
              </div>
            </details>
          </nav>
          <details className="menu-btn">
            <summary aria-label="Menu">Menu</summary>
            <div className="drawer">
              {[...nav, ...guides].map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={current === item.href ? "page" : undefined}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="cols">
          {(config.footerGroups ?? []).map((group) => (
            <div key={group.title}>
              <h3>{group.title}</h3>
              {group.links.map((l) => (
                <Link key={l.href} href={l.href}>
                  {l.label}
                </Link>
              ))}
            </div>
          ))}
        </div>
        {config.footerNote ? <p className="note">{config.footerNote}</p> : null}
      </div>
    </footer>
  );
}
