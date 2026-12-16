"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";

/**
 * Real trust proof for the pricing offer: the number of results the site's
 * tools actually finished in the last 7 days, read from the Worker's
 * aggregate event store (/api/_site/results). It renders the real count
 * only; when there are none yet (or the count cannot be read) it renders
 * nothing at all — the site never shows a zero count as social proof and
 * never invents one.
 */
export default function ResultsProof(): ReactNode {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/_site/results")
      .then((r) => (r.ok ? (r.json() as Promise<{ results_7d?: unknown }>) : null))
      .then((data) => {
        if (!alive || !data) return;
        const n = data.results_7d;
        if (typeof n === "number" && Number.isFinite(n) && n >= 0) setCount(Math.floor(n));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (count === null || count <= 0) return null;
  return (
    <p className="results-proof" data-results-7d={count}>
      <strong>{count.toLocaleString("en-US")}</strong>{" "}
      {count === 1 ? "result" : "results"} completed here in the last 7 days — a
      live count of real finished jobs, not an estimate.
    </p>
  );
}
