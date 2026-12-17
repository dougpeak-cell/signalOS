"use client";

import { useActionState } from "react";
import { requestEarningsBrief } from "@/app/actions/earningsBrief";
import type { BriefResult } from "@/lib/experts/earningsBrief";

export default function EarningsBrief({ symbol }: { symbol: string }): React.JSX.Element {
  const [result, action, pending] = useActionState<BriefResult | null, FormData>(
    () => requestEarningsBrief(symbol), null,
  );
  if (!result || "error" in result) {
    return <form action={action} className="space-y-2">
      <button disabled={pending} className="min-h-11 rounded-lg bg-cyan-200 px-4 font-bold text-slate-950 disabled:opacity-60">
        {pending ? "Checking latest call..." : "Open Sigi Earnings Brief"}
      </button>
      <p className="text-xs text-slate-400">Uses a saved brief or generates one from the latest available call, which may predate the latest results.</p>
      {result && <p role="alert" className="text-amber-200">{result.error}</p>}
    </form>;
  }
  return <div className="space-y-3 border-t border-white/10 pt-3" aria-live="polite">
    <h4 className="font-semibold text-cyan-200">Sigi Earnings Brief · {result.cached ? "Saved" : "New"}</h4>
    <p>FMP call transcript · {result.call}</p>
    {result.points.map(point => <div key={point.topic}>
      <h5 className="font-semibold text-white">{point.topic}</h5>
      <p>{point.text}</p>
      <p className="text-xs text-slate-400">{point.speaker} · Speaker turn {point.line}</p>
    </div>)}
    <p className="text-xs text-slate-400">AI summary. Verify management statements against the original call.</p>
  </div>;
}
