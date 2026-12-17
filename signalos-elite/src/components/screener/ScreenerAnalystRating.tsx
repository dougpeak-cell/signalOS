"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import WallStreetAnalystSummary from "@/components/experts/WallStreetAnalystSummary";
import type { AnalystRating } from "@/lib/experts/researchAlignment";
import { isAnalystRatingSymbol } from "@/lib/tickerAliases";

type RatingResult = { rating: AnalystRating } | { error: string };

function AnalystRatingContent({ ticker }: { ticker: string }): React.JSX.Element {
  const [result, setResult] = useState<RatingResult | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/screener/analyst-rating?symbol=${encodeURIComponent(ticker)}`, {
          signal: controller.signal,
        });
        const data = (await response.json()) as RatingResult;
        if (!response.ok || !("rating" in data)) {
          throw new Error("error" in data ? data.error : "Analyst rating could not be loaded. Please retry.");
        }
        if (!controller.signal.aborted) setResult(data);
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({ error: error instanceof Error ? error.message : "Analyst rating could not be loaded. Please retry." });
        }
      }
    })();
    return () => controller.abort();
  }, [ticker]);

  return (
    <div className="space-y-3 text-sm leading-6 text-slate-300">
      {result == null ? <p role="status">Loading analyst rating...</p>
        : "error" in result ? <p role="alert" className="text-amber-200">{result.error}</p>
        : <WallStreetAnalystSummary rating={result.rating} />}
    </div>
  );
}

export default function ScreenerAnalystRating({ ticker, researchHref }: {
  ticker: string;
  researchHref?: string;
}): React.JSX.Element | null {
  const headingId = useId();
  const [open, setOpen] = useState(false);
  if (!isAnalystRatingSymbol(ticker)) return null;

  return (
    <details
      className="rounded-xl border border-white/10 bg-white/5 px-3"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="min-h-11 cursor-pointer py-3 text-xs font-bold leading-5 text-cyan-100">
        Analyst Rating
      </summary>
      {open && (
        <section aria-labelledby={headingId} className="space-y-3 border-t border-white/10 py-3">
          <h3 id={headingId} className="text-sm font-semibold text-cyan-100">Wall Street analysts</h3>
          <AnalystRatingContent key={ticker} ticker={ticker} />
          {researchHref && <Link href={researchHref} prefetch={false} className="inline-flex min-h-11 items-center text-sm font-semibold text-cyan-200">
            View Analyst Intelligence
          </Link>}
        </section>
      )}
    </details>
  );
}
