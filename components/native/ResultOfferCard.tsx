// The one paid offer, shown right after a tool's result renders — the moment
// the visitor has just seen their extracted frame or lyric video. Carries the
// entry offer only, in the pricing contract's real numbers (Workflow
// $2.99/month or $29.90/year, save 17%; Free stays $0 and unchanged). No
// countdown, no invented review or count, no refund promise, never shown
// while a tool is working. Rendered only in a tool's ready state.
// Funnel marks: data-shipsite-paywall / moment="result" so the delegate
// reports paywall_shown once; the CTA leads with the entry price
// (data-shipsite-cta) and points at the pricing page — checkout is not open
// in this free-first launch, so it never links into /api/pay.
export function ResultOfferCard() {
  return (
    <aside
      className="result-offer"
      data-shipsite-paywall="true"
      data-shipsite-moment="result"
      data-shipsite-offer="workflow"
      aria-label="Workflow plan offer"
    >
      <h3>Workflow — $2.99/month</h3>
      <p className="offer-sub">or $29.90/year — save 17%</p>
      <p>
        The free tools stay as they are: $0, no account, and your files never
        leave your device.
      </p>
      <p>
        Workflow adds 10 projects, 10 naming presets, 200 delivery records per
        month and 20 checklist exports per month.
      </p>
      <a
        className="btn btn-primary offer-cta"
        href="/pricing/"
        data-shipsite-cta="true"
        data-shipsite-moment="result"
        data-shipsite-offer="workflow"
      >
        Get Workflow — $2.99/month
      </a>
      <p className="offer-note">
        Checkout is not open yet — plans, limits and billing terms are on the{" "}
        <a href="/pricing/">pricing page</a>.
      </p>
    </aside>
  );
}
