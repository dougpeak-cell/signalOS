"use client";

import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, Minus } from "lucide-react";
import type { EarningsReport, summarizeEarnings } from "@/lib/experts/earnings";

const metrics = ["eps", "revenue"] as const;
const names = { eps: "EPS", revenue: "Revenue" };
const decimal = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
const month = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
type Metric = typeof metrics[number];
type Scorecard = Pick<ReturnType<typeof summarizeEarnings>, "history" | "eps" | "revenue" | "inferredUsd" | "momentum" | "next">;

function amount(value: number | null, key: Metric, report: EarningsReport, inferredUsd: boolean, signed = false): string {
  if (value == null) return "N/A";
  const currency = report.currency ?? (inferredUsd ? "USD" : null);
  const unit = currency === "USD" ? "$" : currency ? `${currency} ` : "";
  const sign = value < 0 ? "-" : signed && value > 0 ? "+" : "";
  return `${sign}${unit}${(key === "eps" ? decimal : compact).format(Math.abs(value))}`;
}

function surprise(item: EarningsReport[Metric]): string {
  return item.percent == null ? "" : `${item.percent > 0 ? "+" : ""}${item.percent.toFixed(1)}%`;
}

function tone(result: string | null): string {
  if (result === "Beat") return "bg-emerald-400/10 text-emerald-300";
  if (result === "Miss") return "bg-rose-400/10 text-rose-300";
  return "bg-slate-500/15 text-slate-300";
}

function History({ history, inferredUsd, eps, revenue, momentum }: Scorecard): React.JSX.Element {
  const [date, setDate] = useState<string | null>(null);
  const selected = history.find(item => item.date === date) ?? history[0];
  const index = history.indexOf(selected);
  const records = { eps, revenue };
  return <div className="rounded-2xl border border-white/10 bg-slate-900/55 p-3 @sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="font-semibold text-white">Surprise history</h4>
      <div className="flex gap-3 text-xs">
        <span className="text-emerald-300">↑ Beat</span><span className="text-rose-300">↓ Miss</span><span>− Met</span>
      </div>
    </div>
    <div className="my-4 grid grid-cols-2 gap-3">
      {metrics.map(key => {
        const { beats, rate, total } = records[key];
        return <div key={key}>
          <div className="text-xs text-slate-400">{names[key]} beat rate</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
            <strong className="text-xl tracking-tight text-white">{rate == null ? "N/A" : `${+rate.toFixed(1)}%`}</strong>
            {total > 0 && <span className="text-xs">{beats} of {total}</span>}
          </div>
        </div>;
      })}
    </div>
    <div className="flex items-start gap-1" role="group" aria-label="Select a report to inspect actuals and estimates">
      <div className="grid shrink-0 gap-1 pt-1 text-xs font-medium">
        <span className="flex h-9 items-center">EPS</span>
        <span className="flex h-9 items-center"><span className="@sm:hidden">Rev</span><span className="hidden @sm:inline">Revenue</span></span>
      </div>
      {history.slice().reverse().map(item => (
        <button type="button" key={item.date} onClick={() => setDate(item.date)}
          aria-label={`${item.date}: EPS ${item.eps.result ?? "unavailable"}, revenue ${item.revenue.result ?? "unavailable"}`}
          aria-pressed={selected.date === item.date}
          className="grid min-w-0 flex-1 gap-1 rounded-lg py-1 text-center text-xs text-slate-400 hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-white aria-pressed:bg-cyan-300/10 aria-pressed:text-cyan-100 aria-pressed:ring-1 aria-pressed:ring-cyan-300">
          {metrics.map(key => {
            const value = item[key];
            const Icon = value.result === "Beat" ? ArrowUpRight : value.result === "Miss" ? ArrowDownRight : Minus;
            return <span key={key} className={`flex h-9 items-center justify-center rounded-md font-semibold ${tone(value.result)}`}>
              {value.result ? <>
                <Icon aria-hidden size={16} className={value.percent != null && Math.abs(value.percent) < 100 ? "@xl:hidden" : ""} />
                {value.percent != null && Math.abs(value.percent) < 100 && <span className="hidden @xl:inline">{surprise(value)}</span>}
              </> : "?"}
            </span>;
          })}
          <span className="mt-1 text-[10px] leading-tight @sm:text-xs">{month.format(new Date(item.date))}<span className="block">&rsquo;{item.date.slice(2, 4)}</span></span>
        </button>
      ))}
    </div>
    <div className="mt-4 border-t border-white/10 pt-3" aria-live="polite">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-cyan-200">{selected.date} · {selected === history[0] ? "Latest report" : "Selected report"}</p>
        {history.length > 1 && <div className="flex shrink-0 gap-1 @xl:hidden">
          <button type="button" aria-label="Earlier report" disabled={!history[index + 1]} onClick={() => setDate(history[index + 1].date)}
            className="grid size-11 place-items-center rounded-lg border border-white/15 text-cyan-200 disabled:opacity-35"><ChevronLeft size={18} /></button>
          <button type="button" aria-label="Later report" disabled={!history[index - 1]} onClick={() => setDate(history[index - 1].date)}
            className="grid size-11 place-items-center rounded-lg border border-white/15 text-cyan-200 disabled:opacity-35"><ChevronRight size={18} /></button>
        </div>}
      </div>
      <div className="grid grid-cols-[auto_1fr_1fr_1fr] gap-x-2 gap-y-2 text-right text-xs @sm:text-sm @xl:grid-cols-[auto_1fr_1fr_1fr_1fr]">
        <span /><span className="text-slate-400">Actual</span><span className="text-slate-400">Estimate</span>
        <span className="hidden text-slate-400 @xl:block">Difference</span><span className="text-slate-400">Surprise</span>
        {metrics.map(key => {
          const item = selected[key];
          return <div className="contents" key={key}>
            <span className="text-left">{names[key]}</span>
            <span className="min-w-0 text-white">{amount(item.actual, key, selected, inferredUsd)}</span>
            <span className="min-w-0">{amount(item.estimate, key, selected, inferredUsd)}</span>
            <span className="hidden min-w-0 @xl:block">{amount(item.difference, key, selected, inferredUsd, true)}</span>
            <span className="min-w-0"><span className={`rounded px-1 ${tone(item.result)}`}>{surprise(item) || item.result || "N/A"}</span></span>
          </div>;
        })}
      </div>
    </div>
    {momentum && <p className="mt-3 text-xs leading-5 text-slate-400">EPS beats: {momentum.recent}/4 most recent vs. {momentum.earlier}/4 prior.</p>}
  </div>;
}

export default function EarningsScorecard(props: Scorecard): React.JSX.Element {
  const { history, inferredUsd, next } = props;
  const latest = history[0];
  return <div className="@container min-w-0 space-y-3">
    {latest ? <>
      <div className="grid gap-3 @sm:grid-cols-2">
        {metrics.map(key => {
          const item = latest[key];
          return <div key={key} className="rounded-2xl border border-cyan-300/15 bg-linear-to-br from-cyan-300/8 to-slate-900/50 p-4 @lg:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-semibold text-slate-200">{key === "eps" ? "Earnings per share" : "Revenue"}</h4>
              {item.result && <span className={`rounded-md px-2 py-1 text-xs font-semibold ${tone(item.result)}`}>{item.result} {surprise(item)}</span>}
            </div>
            <p className="my-2 text-3xl font-semibold tracking-tight text-white @lg:text-4xl">
              {item.actual == null ? "Pending" : amount(item.actual, key, latest, inferredUsd)}
            </p>
            <div className="flex flex-wrap justify-between gap-x-2 gap-y-1 text-xs @lg:text-sm">
              <span>Est. {amount(item.estimate, key, latest, inferredUsd)}</span>
              {item.difference != null && <span className="font-medium">{amount(item.difference, key, latest, inferredUsd, true)} vs. est.</span>}
            </div>
          </div>;
        })}
      </div>
      <History {...props} />
    </> : <p role="status">Reported earnings unavailable.</p>}
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 px-4 py-3">
      <h4 className="font-semibold text-slate-200">Next expected report</h4>
      {next ? <>
        <span className="text-cyan-200">{next.date}</span>
        {metrics.map(key => <span key={key}>{names[key]} est. {amount(next[key].estimate, key, next, inferredUsd)}</span>)}
      </> : <span className="text-slate-400">No date available</span>}
    </div>
  </div>;
}
