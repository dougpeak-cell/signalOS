import { Suspense } from "react";
import { AudioLines, FileText } from "lucide-react";
import EarningsBrief from "@/components/experts/EarningsBrief";
import EarningsScorecard from "@/components/experts/EarningsScorecard";
import { loadEarnings, loadLatestCall } from "@/lib/experts/earnings";
import { briefLimit } from "@/lib/experts/earningsBrief";
import { FmpDataError } from "@/lib/experts/fmpClient";

type Earnings = Awaited<ReturnType<typeof loadEarnings>>;

function change(value: number | null, suffix = "%"): string {
  return value == null ? "N/A" : `${value > 0 ? "+" : ""}${value.toFixed(1)}${suffix}`;
}

function Statement({ quarter }: Pick<Earnings, "quarter">): React.JSX.Element {
  return <div className="rounded-2xl border border-white/10 bg-slate-900/55 p-4 @sm:p-5">
    <h4 className="flex items-center gap-2 font-semibold text-white">
      <FileText size={16} className="text-cyan-300" aria-hidden />Quarterly statement
    </h4>
    {quarter ? <>
      <p className="mt-3 font-semibold text-slate-100">{quarter.period}</p>
      <p className="text-xs text-slate-400">Period ended {quarter.end}</p>
      {quarter.earlier ? <p className="mt-3 rounded-lg bg-amber-300/10 p-2.5 text-xs leading-5 text-amber-200">
        Earlier quarter · These figures predate the latest results.
      </p> : quarter.matched ? <p className="mt-2 text-xs text-emerald-300">Revenue matches the latest report</p>
        : <p className="mt-2 text-xs text-slate-400">Not matched to the latest report</p>}
      <dl className="mt-4 divide-y divide-white/10">
        {[
          ["Revenue growth YoY", change(quarter.growth)],
          ["Gross margin", quarter.margin == null ? "N/A" : `${quarter.margin.toFixed(1)}%`],
          ["Margin change YoY", change(quarter.marginChange, " pp")],
        ].map(([label, value]) => <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-2 py-2">
          <dt className="text-slate-400">{label}</dt>
          <dd className="text-lg font-semibold text-white">{value}</dd>
        </div>)}
      </dl>
    </> : <p className="mt-3 text-slate-400">No quarterly statement available.</p>}
  </div>;
}

async function CallStatus({ symbol, release }: { symbol: string; release?: string }): Promise<React.JSX.Element> {
  let call: Awaited<ReturnType<typeof loadLatestCall>>;
  try {
    call = await loadLatestCall(symbol);
  } catch (error) {
    if (!(error instanceof FmpDataError)) throw error;
    console.warn("Earnings Intelligence: call dates unavailable.", error.message);
    return <p role="status" className="text-slate-400">Transcript dates temporarily unavailable.</p>;
  }
  if (!call) return <p className="text-slate-400">No transcript listed.</p>;
  const older = release && call.date < release;
  return <>
    <p className="font-semibold text-slate-100">Q{call.quarter} FY{call.year} · {call.date}</p>
    <p className={older ? "text-amber-200" : "text-slate-400"}>
      {older ? "Earlier call · No transcript listed since the latest results." : "Latest transcript listed by FMP"}
    </p>
    {briefLimit() > 0 && <EarningsBrief key={symbol} symbol={symbol} />}
  </>;
}

export default async function EarningsIntelligence({ symbol }: { symbol: string }): Promise<React.JSX.Element> {
  const { history, inferredUsd, eps, revenue, momentum, next, justReported, partial, quarter } = await loadEarnings(symbol);
  const latest = history[0];
  return <section aria-label="Earnings Intelligence" className="@container min-w-0 space-y-4 border-t border-white/10 pt-5 text-sm text-slate-300 tabular-nums [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-xl font-semibold tracking-tight text-white">{symbol} Earnings Intelligence</h3>
      {latest && <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={`rounded-full px-2.5 py-1 font-semibold ${partial ? "bg-amber-300/10 text-amber-200" : justReported ? "bg-emerald-400/10 text-emerald-300" : "bg-cyan-300/10 text-cyan-200"}`}>
          {partial ? "Partial results" : justReported ? "Just reported" : "Latest results"}
        </span>
        <time dateTime={latest.date}>{latest.date}</time>
      </div>}
    </div>
    <div className="grid items-start gap-3 @4xl:grid-cols-[minmax(0,2fr)_minmax(17rem,1fr)] @4xl:gap-4">
      <EarningsScorecard key={symbol} {...{ history, inferredUsd, eps, revenue, momentum, next }} />
      <div className="grid min-w-0 gap-3 @2xl:grid-cols-2 @4xl:grid-cols-1">
        <Statement quarter={quarter} />
        <div className="space-y-3 rounded-2xl border border-white/10 bg-slate-900/55 p-4 @sm:p-5">
          <h4 className="flex items-center gap-2 font-semibold text-white">
            <AudioLines size={16} className="text-cyan-300" aria-hidden />Earnings call
          </h4>
          <Suspense fallback={<p role="status">Checking transcript dates...</p>}>
            <CallStatus symbol={symbol} release={latest?.date} />
          </Suspense>
        </div>
      </div>
    </div>
    <p className="text-xs leading-5 text-slate-400">
      Source: FMP · Release dates, not fiscal period ends. {inferredUsd && "USD inferred from matching statement revenue. "}
      Beat rates exclude missing comparisons. Percent surprises require positive estimates. Compare EPS within reports, not across splits.
    </p>
  </section>;
}
