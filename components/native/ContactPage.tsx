import { siteConfig } from "@/lib/site-config";
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import ContactForm from "./ContactForm";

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

export default function ContactPage({
  route,
  content,
  config,
}: import("@/components/native/registry").NativeRouteProps) {
  const c = content as unknown as {
    h1: string;
    heroText: string;
    ctas?: { label: string; href: string; primary?: boolean }[];
    sections: Array<{ id: string; title: string; body: string; items?: { title: string; body: string }[] }>;
    faq?: { question: string; answer: string }[];
  };
  const t = uiStringsFor(config.language) as unknown as Record<string, string>;
  const formStrings: Record<string, string> = {
    nameLabel: "Name (optional)",
    emailLabel: "Your email",
    messageLabel: "Your message",
    submitLabel: "Send message",
    sending: "Sending…",
    stored: "Your message was stored. A reply comes by email in a few days.",
    failed: "The message could not be stored. Please try again in a moment.",
  };
  return (
    <div className="wrap">
      <SiteHeader config={siteConfig} currentPath={route.path} />
      <main id="main">
        <div className="page-head">
          <h1>{c.h1}</h1>
          <p className="lede">{c.heroText}</p>
        </div>

        <div className="contact-grid">
          <div className="contact-form-col">
            <h2>Write to us</h2>
            <ContactForm strings={formStrings} />
          </div>
          <div className="contact-info">
            {c.sections.map((s) => (
              <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`}>
                <h2 id={`${s.id}-h`}>{s.title}</h2>
                <p className="prose">
                  <InlineText text={s.body} />
                </p>
                {s.items?.length ? (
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
                ) : null}
              </section>
            ))}
          </div>
        </div>

        {c.faq?.length ? (
          <div className="ss-faq">
            {c.faq.map((qa) => (
              <details key={qa.question} className="ss-faq-item">
                <summary>{qa.question}</summary>
                <p className="prose">
                  <InlineText text={qa.answer} />
                </p>
              </details>
            ))}
          </div>
        ) : null}
      </main>
      <SiteFooter config={siteConfig} />
    </div>
  );
}
