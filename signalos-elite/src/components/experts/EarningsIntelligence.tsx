import EarningsBrief from "@/components/experts/EarningsBrief";
import { loadEarnings, type EarningsReport } from "@/lib/experts/earnings";
import { briefLimit } from "@/lib/experts/earningsBrief";

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
const decimal = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });

function change(value: number | null, suffix = "%"): string {
  return value == null ? "Unavailable" : `${value > 0 ? "+" : ""}${value.toFixed(1)}${suffix}`;
}

function Result({ report }: { report: EarningsReport }): React.JSX.Element {
  return <div className="grid gap-3 sm:grid-cols-2">
    {(["eps", "revenue"] as const).map(key => {
      const { actual, estimate, result, difference, percent } = report[key];
      const format = key === "eps" ? decimal.format : compact.format;
      return <div key={key}>
        <p className="font-semibold text-white">{key === "eps" ? "EPS" : "Revenue"} · {actual == null ? "Not reported" : format(actual)}</p>
        <p>Estimate: {estimate == null ? "Unavailable" : format(estimate)}</p>
        {difference != null && <p className={difference > 0 ? "text-emerald-300" : difference < 0 ? "text-rose-300" : ""}>
          {result} · {difference > 0 ? "+" : ""}{format(difference)}{percent != null && ` (${change(percent)})`}
        </p>}
      </div>;
    })}
  </div>;
}

export default async function EarningsIntelligence({ symbol }: { symbol: string }): Promise<React.JSX.Element> {
  const { next, history, quarter, eps, revenue, momentum } = await loadEarnings(symbol);
  const [latest, ...earlier] = history;
  const rate = (record: typeof eps) => record.rate == null ? "No comparisons" :
    `${record.beats}/${record.total} (${record.rate.toFixed(1)}%)`;
  return <section aria-label="Earnings Intelligence" className="min-w-0 space-y-4 break-words border-t border-white/10 pt-4 text-sm text-slate-300">
    <h3 className="text-lg font-semibold text-white">{symbol} Earnings Intelligence</h3>
    <div className="rounded-xl border border-cyan-300/20 bg-cyan-300/5 p-3">
      <h4 className="font-semibold text-cyan-200">Next expected report · {next?.date ?? "Unavailable"}</h4>
      {next && <p className="mt-1">EPS estimate: {next.eps.estimate == null ? "Unavailable" : decimal.format(next.eps.estimate)}
        {" · "}Revenue estimate: {next.revenue.estimate == null ? "Unavailable" : compact.format(next.revenue.estimate)}</p>}
    </div>
    <h4 className="font-semibold text-cyan-200">Latest results · {latest?.date ?? "Unavailable"}</h4>
    {latest && <>
      <Result report={latest} />
      <div className="grid gap-2 rounded-xl bg-white/5 p-3 sm:grid-cols-2">
        <p>EPS beats: {rate(eps)}</p><p>Revenue beats: {rate(revenue)}</p>
      </div>
      {momentum && <p>EPS momentum: {momentum.recent} beats in the latest four reports vs. {momentum.earlier} in the prior four.</p>}
      <p className="text-xs text-slate-400">Last {history.length} reports, counting only actuals with estimates. Surprise percentages require positive estimates.</p>
    </>}
    {quarter ? <div>
      <h4 className="mb-1 font-semibold text-cyan-200">Latest statement · {quarter.period} ending {quarter.end}</h4>
      <p>Revenue growth YoY: {change(quarter.growth)}</p>
      <p>Gross margin: {quarter.margin == null ? "Unavailable" : `${quarter.margin.toFixed(1)}%`}
        {" · "}YoY change: {change(quarter.marginChange, " pp")}</p>
    </div> : <p>Quarterly statements unavailable.</p>}
    {earlier.length > 0 && <details>
      <summary className="min-h-11 cursor-pointer py-3 font-semibold text-cyan-200">Earlier reports ({earlier.length})</summary>
      {earlier.map(item => <div key={item.date} className="space-y-2 border-t border-white/10 py-3">
        <p className="text-cyan-200">{item.date}</p><Result report={item} />
      </div>)}
    </details>}
    <p className="text-xs leading-5 text-slate-400">Source: FMP earnings calendar and quarterly statements. Calendar amounts are in provider units; compare EPS within each report, not across splits. Statement periods can lag announcements.</p>
    {briefLimit() > 0 && <EarningsBrief key={symbol} symbol={symbol} />}
  </section>;
}
