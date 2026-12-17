import Form from "next/form";
import Link from "next/link";
import { after } from "next/server";
import { Suspense } from "react";
import EarningsIntelligence from "@/components/experts/EarningsIntelligence";
import { money } from "@/components/experts/WallStreetAnalystSummary";
import WatchlistToggleButton from "@/components/watchlist/WatchlistToggleButton";
import { loadAnalystIntelligence, type AnalystObservation } from "@/lib/experts/analystIntelligence";
import { loadAnalystRevisions, registerAnalystInterest, type AnalystRevisions } from "@/lib/experts/analystHistory";
import { isAnalystRatingSymbol, normalizeTicker } from "@/lib/tickerAliases";

const revenueFormat = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2,
});

function RevisionRow({ label, change, revenue = false }: {
  label: string;
  change: AnalystRevisions["target"];
  revenue?: boolean;
}): React.JSX.Element {
  const format = revenue ? revenueFormat.format : money;
  const direction = !change || change.current === change.previous ? "Unchanged"
    : change.current > change.previous ? "Raised" : "Lowered";
  return (
    <div className="space-y-1">
      <dt className="font-semibold text-slate-200">{label}</dt>
      <dd>
        {change ? <>
          <span className={direction === "Raised" ? "text-emerald-300" : direction === "Lowered" ? "text-rose-300" : "text-slate-300"}>
            {direction}{change.percent != null && change.percent !== 0 &&
              ` (${change.percent > 0 ? "+" : ""}${change.percent.toFixed(2)}%)`}
          </span>
          <p>{format(change.previous)} to {format(change.current)}</p>
          <p className="text-xs text-slate-400">Since {change.since}</p>
        </> : "No comparable readings"}
      </dd>
    </div>
  );
}

async function RevisionHistory({ current, now }: { current: AnalystObservation; now: Date }): Promise<React.JSX.Element> {
  let revisions: AnalystRevisions | null;
  try {
    revisions = await loadAnalystRevisions(current, now);
  } catch (error) {
    console.error("Unable to load analyst revisions.", error);
    return <p role="status" className="text-sm text-amber-200">Analyst revision history is temporarily unavailable.</p>;
  }
  return (
    <section aria-label="Analyst revisions" className="space-y-3 border-t border-white/10 pt-3 text-sm text-slate-300">
      <h4 className="font-semibold text-cyan-200">Target revisions and earnings momentum</h4>
      {!revisions ? <p>Waiting for a prior daily observation. No revision can be calculated yet.</p> : <>
        {revisions.consensus && <p>Consensus: {revisions.consensus.previous} to {revisions.consensus.current} since {revisions.consensus.since}</p>}
        <dl className="grid gap-3 sm:grid-cols-3">
          <RevisionRow label="Consensus target" change={revisions.target} />
          <RevisionRow label="Forward EPS" change={revisions.eps} />
          <RevisionRow label="Forward revenue" change={revisions.revenue} revenue />
        </dl>
        {revisions.splitWarning && <p className="text-xs text-amber-200">{revisions.splitWarning}</p>}
        <p className="text-xs leading-5 text-slate-400">
          Compared with the earliest matching SigiOS observation in the past 30 days, not a publication date.
          {current.estimate && ` Earnings estimates use the fiscal year ending ${current.estimate.date}.`}
        </p>
      </>}
    </section>
  );
}

async function AnalystResults({ symbol }: { symbol: string }): Promise<React.JSX.Element> {
  const now = new Date();
  const { rating, quote, upside, activity, estimate } = await loadAnalystIntelligence(symbol, now);
  if (!rating && !quote && !activity && !estimate) {
    return <p role="alert" className="text-sm text-amber-200">No verified data for {symbol}. Check the ticker or retry.</p>;
  }
  const total = rating ? rating.buy + rating.hold + rating.sell : 0;
  if (rating || estimate?.eps != null || estimate?.revenue != null) {
    after(() => registerAnalystInterest(symbol));
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xl font-bold">{symbol} {quote && <span className="font-normal text-slate-300">{money(quote.price)}</span>}</h3>
        <WatchlistToggleButton key={symbol} ticker={symbol} compact />
      </div>
      <div className="grid min-w-0 gap-4 text-sm text-slate-300 lg:grid-cols-3">
        <div className="space-y-2 border-t border-white/10 pt-3">
          <h4 className="font-semibold text-cyan-200">Analyst consensus</h4>
          {rating ? <>
            <p className="text-lg font-semibold text-white">{rating.consensus}</p>
            <div className="flex h-1.5 overflow-hidden rounded-full" aria-hidden="true">
              <span className="bg-emerald-400" style={{ width: `${100 * rating.buy / total}%` }} />
              <span className="bg-amber-300" style={{ width: `${100 * rating.hold / total}%` }} />
              <span className="bg-rose-400" style={{ width: `${100 * rating.sell / total}%` }} />
            </div>
            <p>{rating.buy} buy / {rating.hold} hold / {rating.sell} sell</p>
            <p className="text-xs text-slate-400">Includes strong ratings.</p>
          </> : <p>Consensus unavailable.</p>}
        </div>
        <div className="space-y-2 border-t border-white/10 pt-3">
          <h4 className="font-semibold text-cyan-200">Consensus price target</h4>
          <p className="text-lg font-semibold text-white">{money(rating?.targetConsensus ?? null)}</p>
          {upside != null && <p>{upside > 0 ? "+" : ""}{upside.toFixed(1)}% vs. quoted price</p>}
          <p>Low / high: {money(rating?.targetLow ?? null)} / {money(rating?.targetHigh ?? null)}</p>
          <p className="text-xs text-slate-400">{quote ? `Quote: ${quote.asOf.slice(0, 16).replace("T", " ")} UTC` : "Quote unavailable."}</p>
        </div>
        <div className="space-y-2 border-t border-white/10 pt-3">
          <h4 className="font-semibold text-cyan-200">Analyst activity · 30 days</h4>
          {activity ? <>
            <p className="text-lg font-semibold text-white">
              {activity.upgrades > activity.downgrades ? "More upgrades" : activity.downgrades > activity.upgrades ? "More downgrades" :
                activity.upgrades ? "Even split" : "No changes reported"}
            </p>
            <p>{activity.upgrades} upgrades / {activity.downgrades} downgrades</p>
            <p className="text-xs text-slate-400">{activity.from} to {activity.through}</p>
          </> : <p>Rating activity unavailable.</p>}
          <Link href={`/experts/stocks/${encodeURIComponent(symbol)}`} className="inline-flex min-h-11 items-center font-semibold text-cyan-200 hover:underline">
            View {symbol} analyst history
          </Link>
        </div>
      </div>
      <details className="border-t border-white/10 text-sm text-slate-300">
        <summary className="min-h-11 cursor-pointer py-3 font-semibold text-cyan-200">Forward earnings estimates</summary>
        {estimate ? <div className="flex flex-wrap gap-x-6 gap-y-2">
          <p>Fiscal year ending {estimate.date}</p>
          <p>Average EPS: {money(estimate.eps)}</p>
          <p>Average revenue: {estimate.revenue == null ? "Unavailable" : revenueFormat.format(estimate.revenue)}</p>
        </div> : <p>Forward estimates unavailable.</p>}
      </details>
      <Suspense fallback={<p role="status" className="text-sm text-slate-400">Checking revision history...</p>}>
        <RevisionHistory current={{ symbol, rating, estimate }} now={now} />
      </Suspense>
      <p className="text-xs leading-5 text-slate-400">
        Source: FMP. Consensus and targets are undated snapshots. Published rating actions do not measure changes in consensus.
      </p>
    </>
  );
}

export default function AnalystIntelligence({ query, mobilePreview }: {
  query?: string | string[];
  mobilePreview: boolean;
}): React.JSX.Element {
  const symbol = typeof query === "string" ? normalizeTicker(query) : "";
  return (
    <section aria-label="Sigi Analyst Intelligence" className="min-w-0 space-y-4 rounded-2xl border border-cyan-400/20 bg-slate-950/80 p-4 text-white md:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-xl font-semibold">Sigi Analyst Intelligence</h2>
        <Form action="/experts" className="flex w-full min-w-0 items-end gap-2 sm:max-w-sm">
          {mobilePreview && <input type="hidden" name="mobilePreview" value="1" />}
          <label className="min-w-0 flex-1 text-xs text-slate-300">
            Stock ticker
            <input key={symbol} name="symbol" defaultValue={symbol} required maxLength={12} placeholder="e.g. NVDA"
              spellCheck={false} autoCapitalize="characters"
              className="mt-1 block min-h-11 w-full rounded-lg border border-white/15 bg-slate-900 px-3 text-base uppercase text-white" />
          </label>
          <button type="submit" className="min-h-11 rounded-lg bg-cyan-200 px-4 text-sm font-bold text-slate-950">Research</button>
        </Form>
      </div>
      {query == null ? <p className="text-sm text-slate-300">Look up ratings, price targets, recent upgrades, forward estimates and quarterly earnings.</p>
        : !isAnalystRatingSymbol(symbol) ? <p role="alert" className="text-sm text-amber-200">Enter a valid ticker, such as AAPL or BRK.B.</p>
        : <><Suspense key={symbol} fallback={<p role="status">Checking {symbol} analyst data...</p>}>
          <AnalystResults symbol={symbol} />
        </Suspense>
        <Suspense key={`earnings-${symbol}`} fallback={<p role="status">Checking {symbol} earnings...</p>}>
          <EarningsIntelligence symbol={symbol} />
        </Suspense></>}
    </section>
  );
}
