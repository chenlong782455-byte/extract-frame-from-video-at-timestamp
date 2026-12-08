"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "@/lib/site-config";
import { recordSiteEvent } from "@/lib/site-events";
import { uiStringsFor, type UiStrings } from "@/lib/ui-strings";

type HeaderProps = { config: SiteConfig; currentPath?: string; strings?: UiStrings };

export function SiteHeader({ config, currentPath, strings = uiStringsFor("en") }: HeaderProps) {
  const pathname = usePathname() || currentPath || "/";
  const [open, setOpen] = useState(false);
  useEffect(() => {
    recordSiteEvent("page_view", { path: pathname });
    if (pathname === "/pricing" || pathname.startsWith("/pricing/")) {
      recordSiteEvent("price_view", { path: pathname });
    }
  }, [pathname]);
  const active = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  return (
    <>
      <a className="skip-link" href="#main-content">{strings.skipToContent}</a>
      <header className="site-header">
        <div className="container header-inner">
          <a className="brand" href="/" aria-label={config.brandName}>
            <img src={config.brandLogo ?? "/brand/logo.svg"} alt="" width={36} height={36} />
            <span>{config.brandName}</span>
          </a>
          <nav className="site-nav" aria-label="Main navigation">
            {config.nav.map((link) => (
              <a key={link.href} href={link.href} aria-current={active(link.href) ? "page" : undefined}>{link.label}</a>
            ))}
          </nav>
          <a className="header-action" href="/#tool">{strings.openVideo}</a>
          <button className="nav-toggle" type="button" aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen((value) => !value)}>
            {open ? strings.menuClose : strings.menuOpen}
          </button>
        </div>
        <nav id="mobile-nav" className="mobile-nav" aria-label="Mobile navigation">
          {config.nav.map((link) => (
            <a key={link.href} href={link.href} aria-current={active(link.href) ? "page" : undefined} onClick={() => setOpen(false)}>{link.label}</a>
          ))}
        </nav>
      </header>
    </>
  );
}

export function SiteFooter({ config, strings = uiStringsFor("en") }: { config: SiteConfig; strings?: UiStrings }) {
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand">
          <a className="brand" href="/"><img src={config.brandLogo ?? "/brand/logo.svg"} alt="" width={32} height={32} /><span>{config.brandName}</span></a>
          <p>{config.footerNote}</p>
        </div>
        {(config.footerGroups ?? []).map((group) => (
          <div className="footer-group" key={group.title}>
            <h2>{group.title}</h2>
            <ul>
              {group.links.map((link) => <li key={link.href}><a href={link.href}>{link.label}</a></li>)}
            </ul>
          </div>
        ))}
      </div>
      <div className="container footer-smallprint"><span>{strings.localOnly}</span>
          <a href="https://shipsite.ai" target="_blank" rel="noreferrer">Made with ShipSite.ai</a></div>
    </footer>
  );
}
