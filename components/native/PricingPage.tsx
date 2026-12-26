import { siteConfig } from "@/lib/site-config";
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import ResultsProof from "@/components/native/ResultsProof";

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

type Faq = { question: string; answer: string };

type TableSpec = {
  caption: string;
  columns: string[];
  rows: { cells: string[] }[];
  lastCheckedAt?: string;
};

function PlanTable({ table }: { table: TableSpec }): ReactNode {
  return (
    <>
      <div className="tablewrap">
        <table>
          <caption>{table.caption}</caption>
          <thead>
            <tr>
              {table.columns.map((col) => (
                <th key={col} scope="col">{col}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((r) => (
              <tr key={r.cells[0]}>
                {r.cells.map((cell, i) =>
                  i === 0 ? <th key={i} scope="row">{cell}</th> : <td key={i}>{cell}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.lastCheckedAt ? (
        <p className="smallprint">
          Figures checked{" "}
          <time dateTime={table.lastCheckedAt}>{table.lastCheckedAt}</time>.
        </p>
      ) : null}
    </>
  );
}

export default function PricingPage({
  route,
  content,
}: import("@/components/native/registry").NativeRouteProps) {
  const c = content as unknown as {
    h1: string;
    heroText: string;
    ctas?: { label: string; href: string; primary?: boolean }[];
    sections: Array<{
      id: string;
      title: string;
      body: string;
      items?: { title: string; body: string }[];
      table?: {
        caption: string;
        columns: string[];
        rows: { cells: string[] }[];
        lastCheckedAt?: string;
      };
    }>;
    faq: Faq[];
  };
  const plans = c.sections.find((s) => s.id === "plans");
  // Every frozen section renders in content order under its own id, so
  // #comparison, #cloud-processing and any later section exist as anchors.
  const rest = c.sections.filter((s) => s.id !== "plans");
  return (
    <div className="wrap">
      <SiteHeader config={siteConfig} currentPath={route.path} />
      <main id="main">
        <div className="page-head">
          <h1>{c.h1}</h1>
          <p className="lede">{c.heroText}</p>
          {c.ctas?.find((cta) => cta.primary) ? (
            <Link className="btn-primary" href={c.ctas.find((cta) => cta.primary)!.href}>
              {c.ctas.find((cta) => cta.primary)!.label}
            </Link>
          ) : null}
        </div>

        {plans ? (
          <section id="plans" aria-labelledby="plans-h" className="plans-section">
            <h2 id="plans-h">{plans.title}</h2>
            <p className="section-body prose" style={{ maxWidth: "65ch" }}>
              <InlineText text={plans.body} />
            </p>
            <p className="smallprint">
              <a href="/api/pay/portal" data-shipsite-billing-portal>Manage or cancel your plan</a>
              {" "}— change the card, read invoices, or cancel a subscription. The same control is in the account menu.
            </p>
            <div className="plans" role="list">
              {(plans.items ?? []).map((p) => {
                const tiers: Record<string, string> = {
                  Pro: "pro", "Pro (yearly)": "pro-annual",
                  Studio: "studio", "Studio (yearly)": "studio-annual",
                  "Cloud Pass": "cloud-pass",
                };
                const offer = tiers[p.title];
                return (
                  <article
                    key={p.title}
                    className="plan"
                    role="listitem"
                    data-plan={p.title}
                    {...(offer ? { "data-shipsite-paywall": true, "data-shipsite-moment": "page", "data-shipsite-offer": offer } : {})}
                  >
                    <h3>{p.title}</h3>
                    <p className="prose plan-body"><InlineText text={p.body} /></p>
                    {offer && (
                      <a href={`/api/pay/checkout?plan=${offer}`} data-shipsite-checkout="true"
                        data-shipsite-cta="true" data-product={offer}>
                        Get {p.title} — {p.body.split(/\. |,/)[0]}
                      </a>
                    )}
                  </article>
                );
              })}
            </div>
            <ResultsProof />
            <p className="offer-terms">
              Cancel any time: a plan stays available until the end of the
              period already paid for and the next period is not charged. Within
              14 days of a charge, a billing error, a duplicate, or a paid job
              that failed to deliver a result is refunded in full — write
              through the <Link href="/contact/">contact form</Link>. Full terms
              on the <Link href="/refund/">refund policy</Link> page.
            </p>
          </section>
        ) : null}

        {rest.map((s) => (
          <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`}>
            <h2 id={`${s.id}-h`}>{s.title}</h2>
            {s.body ? (
              <p className="section-body prose" style={{ maxWidth: "65ch" }}>
                <InlineText text={s.body} />
              </p>
            ) : null}
            {s.table ? <PlanTable table={s.table} /> : null}
            {s.items ? (
              <div className="plans" role="list">
                {s.items.map((p) => (
                  <article key={p.title} className="plan" role="listitem" data-plan={p.title}>
                    <h3>{p.title}</h3>
                    <p className="prose plan-body"><InlineText text={p.body} /></p>
                  </article>
                ))}
              </div>
            ) : null}
          </section>
        ))}

        {c.faq?.length ? (
          <section id="faq" aria-labelledby="faq-h">
            <h2 id="faq-h">Frequently asked questions</h2>
            <dl className="faq">
              {c.faq.map((f) => (
                <div key={f.question}>
                  <dt>{f.question}</dt>
                  <dd><InlineText text={f.answer} /></dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}
      </main>
      <SiteFooter config={siteConfig} />
    </div>
  );
}
