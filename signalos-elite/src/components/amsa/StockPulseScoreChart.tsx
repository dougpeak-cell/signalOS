"use client";

import { useState, type ReactElement } from "react";
import type { AMSAPulseSnapshot } from "@/lib/amsa/types";

type Props = {
  symbol: string;
  score: number;
  label: string;
  history: AMSAPulseSnapshot[];
  loading: boolean;
  error: boolean;
};

const windows = { "1W": 7, "1M": 30, "3M": 90 } as const;
const dateLabel = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export default function StockPulseScoreChart({ symbol, score, label, history, loading, error }: Props): ReactElement {
  const [range, setRange] = useState<keyof typeof windows>("1M");
  const end = Date.parse(history.at(-1)?.sourceUpdatedAt ?? "");
  const points = history.flatMap((snapshot) => {
    const time = Date.parse(snapshot.sourceUpdatedAt ?? "");
    return snapshot.score !== null && time > end - windows[range] * 86_400_000
      ? [{ time, score: snapshot.score }] : [];
  });
  const first = points[0];
  const last = points.at(-1);
  const line = first && last && first.time < last.time ? points.map((point, index) =>
    `${index ? "L" : "M"}${3 + 394 * (point.time - first.time) / (last.time - first.time)},${104 - point.score}`,
  ).join(" ") : null;
  const tone = score >= 68 ? "text-emerald-300" : score >= 48 ? "text-amber-200" : "text-rose-300";

  return <section aria-label={`${symbol} Pulse score chart`} className="min-w-0 rounded-xl border border-white/10 bg-[#0b181d] p-4">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 className="font-semibold text-white">{symbol} Pulse score</h3>
      <span className={`text-sm font-bold tabular-nums ${tone}`}>{label} &middot; {score.toLocaleString("en-US", { maximumFractionDigits: 1 })}/100</span>
    </div>
    <div className="mt-4 h-2 rounded-full bg-linear-to-r from-rose-400 via-amber-200 to-emerald-400">
      <div className="relative mx-1"><span style={{ left: `${score}%` }} className="absolute -top-1 size-4 -translate-x-1/2 rounded-full border-2 border-white bg-slate-900" /></div>
    </div>
    <div className="mt-2 flex justify-between text-[11px] text-slate-400"><span>0 &middot; Critical</span><span>100 &middot; Elite</span></div>
    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
      <h4 className="text-sm font-semibold">Daily Pulse history</h4>
      <div role="group" aria-label="History range" className="flex gap-1">
        {(Object.keys(windows) as (keyof typeof windows)[]).map((option) => <button key={option} type="button"
          aria-pressed={range === option} onClick={() => setRange(option)}
          className="min-h-11 rounded px-2.5 text-xs text-slate-400 aria-pressed:bg-teal-300/15 aria-pressed:text-teal-100">{option}</button>)}
      </div>
    </div>
    {line && first && last ? <figure className="mt-3">
      <div className="flex gap-2">
        <svg role="img" aria-label={`${symbol}: ${points.length} verified Pulse readings, from ${first.score} to ${last.score} out of 100`}
          viewBox="0 0 400 108" preserveAspectRatio="none" className="h-32 min-w-0 flex-1 text-teal-300">
          {[4, 54, 104].map((y) => <path key={y} d={`M3 ${y}H397`} stroke="#324248" />)}
          <path d={`${line} V104 H3 Z`} fill="currentColor" fillOpacity=".18" />
          <path d={line} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="flex flex-col justify-between text-right text-[10px] text-slate-400"><span>100</span><span>50</span><span>0</span></div>
      </div>
      <figcaption className="mt-1 flex justify-between pr-6 text-[11px] text-slate-400">
        <span>{dateLabel.format(first.time)}</span><span>{dateLabel.format(last.time)}</span>
      </figcaption>
    </figure> : <p role="status" className="py-5 text-xs leading-5 text-slate-400">{loading ? "Loading verified history..." :
      error ? "Verified history is temporarily unavailable." : "This range needs two verified daily readings to show a trend."}</p>}
  </section>;
}
