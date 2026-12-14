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

type NavItem = { label: string; href: string };

type ChromeConfig = {
  brandLogo?: string;
  nav?: NavItem[];
  navGroups?: Array<{ label: string; items?: NavItem[] }>;
  footerGroups?: Array<{ title: string; links: NavItem[] }>;
  footerNote?: string;
};

const BRAND_NAME = "Frame from Video";

function chromeConfig(config: SiteConfig): ChromeConfig {
  return config as unknown as ChromeConfig;
}

export function SiteHeader({
  config,
  currentPath,
}: {
  config: SiteConfig;
  currentPath?: string;
}) {
  const routePath = usePathname();
  const path = currentPath ?? routePath;
  const cfg = chromeConfig(config);
  const current = (href: string) => (path === href ? "page" : undefined);
  const guides = cfg.navGroups?.[0]?.items ?? [];
  return (
    <Header
      brand={
        <Brand
          name={BRAND_NAME}
          logo={
            cfg.brandLogo ? (
              <img src={cfg.brandLogo} alt="" width={28} height={28} />
            ) : undefined
          }
        />
      }
      links={(cfg.nav ?? []).map((item) => (
        <Link key={item.href} href={item.href} aria-current={current(item.href)}>
          {item.label}
        </Link>
      ))}
      group={
        guides.length
          ? {
              label: cfg.navGroups?.[0]?.label ?? "Guides",
              links: guides.map((item) => (
                <Link key={item.href} href={item.href} aria-current={current(item.href)}>
                  {item.label}
                </Link>
              )),
            }
          : undefined
      }
    />
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const cfg = chromeConfig(config);
  return (
    <Footer
      smallprint={
        <>
          {cfg.footerNote ? <p>{cfg.footerNote}</p> : null}
          <p>© {new Date().getFullYear()} Frame from Video. All rights reserved.</p>
        </>
      }
    >
      {(cfg.footerGroups ?? []).map((group) => (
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
