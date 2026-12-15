"use client";

/**
 * The site's chrome: header and footer, drawn from the approved home comp
 * (warm charcoal, amber accent). The geometry — the sticky bar, the phone
 * drawer, the footer columns — is the layout kit's (components/Layout.tsx
 * Header/Footer); this file only supplies the site's own links and marks
 * from lib/site-config.json. Measurement (page_view, price_view, the tool
 * steps and the selling funnel) is mounted once by the kit's Header/Footer
 * through SiteEvents, so this file adds none.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "@/lib/site-config";
import { Brand, Footer, Header } from "@/components/Layout";

export function SiteHeader({
  config,
  currentPath,
}: {
  config: SiteConfig;
  currentPath?: string;
}) {
  const routePath = usePathname();
  const path = currentPath ?? routePath;
  const current = (href: string) => (path === href ? "page" : undefined);
  const guides = config.navGroups?.[0]?.items ?? [];
  // First Tab stop on every page: a skip link to the main content. All native
  // pages render <main id="main">.
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <Header
      brand={
        <Brand
          name={config.brandName}
          logo={
            config.brandLogo ? (
              <img
                src={config.brandLogo}
                alt=""
                width={28}
                height={28}
                className="brand-logo"
              />
            ) : undefined
          }
        />
      }
      links={config.nav.map((item) => (
        <Link key={item.href} href={item.href} aria-current={current(item.href)}>
          {item.label}
        </Link>
      ))}
      group={
        guides.length
          ? {
              label: config.navGroups?.[0]?.label ?? "Guides",
              links: guides.map((item) => (
                <Link key={item.href} href={item.href} aria-current={current(item.href)}>
                  {item.label}
                </Link>
              )),
            }
          : undefined
      }
    />
    </>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  return (
    <Footer
      smallprint={
        <>
          {config.footerNote ? <p>{config.footerNote}</p> : null}
          <p>© {new Date().getFullYear()} {config.brandName}. All rights reserved.</p>
        </>
      }
    >
      {(config.footerGroups ?? []).map((group) => (
        <nav key={group.title} aria-label={group.title}>
          <h3>{group.title}</h3>
          <ul>
            {group.links.map((link) => (
              <li key={link.href}>
                <Link href={link.href}>{link.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
      ))}
    </Footer>
  );
}
