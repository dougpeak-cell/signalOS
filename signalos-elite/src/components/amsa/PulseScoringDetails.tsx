import type { StockPulseScoring } from "@/lib/fundamentals/valuationScore";
import { formatMarketTimestamp } from "@/lib/market/formatMarketTimestamp";

type Props = { scoring?: StockPulseScoring | null; symbol?: string };

function number(value: number | null): string {
  return value === null ? "--" : value.toFixed(2);
}

export default function PulseScoringDetails({ scoring, symbol }: Props): React.JSX.Element | null {
  if (!scoring) return null;
  const fundamentals = scoring.fundamentals;
  return (
    <details className="rounded-xl border border-white/10 bg-white/[0.025] p-3 text-xs leading-6 text-slate-400">
      <summary className="cursor-pointer font-semibold text-slate-200">
        {symbol ? `${symbol} - ` : ""}{scoring.basis === "blended"
          ? `75% AMSA ${number(scoring.technicalScore)} + 25% Fundamentals ${number(fundamentals.score)}`
          : "Technical-only Pulse: fundamentals unavailable"}
        {fundamentals.status === "partial" ? " - Partial fundamentals" : ""}
      </summary>
      <p className="mt-2">
        Fundamentals is a sector-relative valuation score, not a complete measure of business quality.
        P/E carries 30%, PEG 25%, EV/EBITDA 15%, Price/Sales 10%, Price/Book 10%,
        and Price/Operating Cash Flow 10%. Missing or non-positive ratios are excluded, not scored as cheap.
        At least two metrics and 35% of the metric weight must be supported.
        Available weights are then normalized.
      </p>
      <p className="mt-2">
        Each metric is 50 at the tracked sector peer median, 100 at half the median, and 0 at twice
        the median, with logarithmic interpolation and a 0-100 cap. At least five other stocks
        with meaningful ratios are required for each median. These are tracked-peer comparisons, not whole-sector medians.
      </p>
      <p className="mt-2">
        Sector: {fundamentals.sector ?? "Unavailable"}.
        {" "}Fundamentals coverage: {fundamentals.coveragePercent}% of metric weight.
        {" "}TTM ratios retrieved {formatMarketTimestamp(fundamentals.retrievedAt) ?? "at an unavailable time"} ET.
        Technical bars use completed sessions; ratios are the latest provider TTM data and may have a different effective date.
        Forward estimates and five-year averages are not inferred.
      </p>
      {fundamentals.warning ? <p className="mt-2 text-amber-200">{fundamentals.warning}</p> : null}
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-145 text-left text-xs tabular-nums">
          <caption className="sr-only">{symbol ?? "Stock"} fundamentals valuation breakdown</caption>
          <thead className="border-y border-white/10 text-slate-400">
            <tr>
              <th scope="col" className="p-2">Metric</th>
              <th scope="col" className="p-2">Score / 100</th>
              <th scope="col" className="p-2">Stock</th>
              <th scope="col" className="p-2">Peer Median</th>
              <th scope="col" className="p-2">Diff. to Peers</th>
              <th scope="col" className="p-2">Peers</th>
            </tr>
          </thead>
          <tbody>
            {fundamentals.metrics.map((metric) => (
              <tr key={metric.key} className="border-b border-white/[0.07]">
                <th scope="row" className="p-2 font-medium text-slate-300">{metric.label}</th>
                <td className="p-2">
                  <span className={`rounded px-2 py-1 font-bold ${metric.score === null ? "text-slate-500"
                    : metric.score >= 68 ? "bg-emerald-400/20 text-emerald-200"
                      : metric.score >= 48 ? "bg-amber-300/20 text-amber-200" : "bg-rose-400/20 text-rose-200"}`}>
                    {metric.score === null ? "--" : metric.score.toFixed(1)}
                  </span>
                </td>
                <td className="p-2" title={metric.value === null ? "Provider ratio unavailable" : String(metric.value)}>
                  {metric.status === "not-meaningful" ? "N/M" : number(metric.value)}
                </td>
                <td className="p-2">{number(metric.sectorMedian)}</td>
                <td className="p-2">{metric.differencePercent === null ? "--"
                  : `${metric.differencePercent > 0 ? "+" : ""}${metric.differencePercent.toFixed(1)}%`}</td>
                <td className="p-2">{metric.peerCount}{metric.status === "insufficient-peers" ? " (insufficient)" : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2">
        N/M = not meaningful. A lower valuation multiple is not a buy signal.
        If fundamentals cannot be scored, Pulse explicitly falls back to 100% technical AMSA.
        History and change alerts do not compare different scoring models or technical-only and blended readings.
      </p>
    </details>
  );
}
