"use client";

import { useEffect, useRef, useState } from "react";
import PulseScoringDetails from "@/components/amsa/PulseScoringDetails";
import StockPulseScoreChart from "@/components/amsa/StockPulseScoreChart";
import { loadStockPulseHistory } from "@/lib/amsa/evolution/loadStockPulseHistory";
import type { AMSAPulseSnapshot } from "@/lib/amsa/types";
import { formatMarketTimestamp } from "@/lib/market/formatMarketTimestamp";
import {
  MAX_SECTOR_READINGS,
  PULSE_SCORE_COLUMNS,
  PULSE_SECTORS,
  type PulseSector,
  type SectorPulseReading,
  type SectorPulseReadings as Readings,
} from "@/lib/vision/sector-pulse";

type Props = {
  activeSymbol: string | null;
  onSelect: (symbol: string) => void;
};

function SelectedScoreChart({ reading }: { reading: SectorPulseReading }): React.JSX.Element {
  const [history, setHistory] = useState<AMSAPulseSnapshot[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]);
    loadStockPulseHistory(reading.symbol, reading.scoring, signal).then((points) => {
      if (!controller.signal.aborted) setHistory(points);
    }).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => controller.abort();
  }, [reading.symbol, reading.scoring]);
  return <StockPulseScoreChart symbol={reading.symbol} score={reading.score} label={reading.state}
    history={history ?? []} loading={!history && !error} error={error} />;
}

function ScoreBadge({ score }: { score: number | undefined }): React.JSX.Element {
  const tone = score === undefined ? "bg-white/5 text-slate-500"
    : score >= 80 ? "bg-emerald-400/90 text-emerald-950"
      : score >= 68 ? "bg-emerald-300/25 text-emerald-200"
        : score >= 48 ? "bg-amber-300/20 text-amber-200"
          : "bg-rose-400/20 text-rose-200";
  return (
    <span className={`inline-flex min-w-12 justify-center rounded-md px-2 py-1 text-sm font-bold tabular-nums ${tone}`}>
      {score === undefined ? "--" : score.toFixed(1)}
    </span>
  );
}

export default function SectorPulseReadings({ activeSymbol, onSelect }: Props): React.JSX.Element {
  const [sector, setSector] = useState<PulseSector>("Technology");
  const [expanded, setExpanded] = useState(false);
  const [data, setData] = useState<Readings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setData(null);
    async function load(): Promise<void> {
      try {
        const response = await fetch(`/api/vision/sector-pulse?sector=${encodeURIComponent(sector)}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const payload = await response.json() as Readings & { error?: string };
        if (!response.ok) throw new Error(payload.error ?? "Sector Pulse readings could not be loaded.");
        if (!controller.signal.aborted) setData(payload);
      } catch (cause) {
        if (!controller.signal.aborted) {
          console.error("Sector Pulse load failed", cause);
          setError(cause instanceof Error ? cause.message : "Sector Pulse readings could not be loaded.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [sector, revision]);

  const currentData = data?.sector === sector ? data : null;
  const session = currentData?.listedSession;
  const visibleReadings = currentData?.readings.slice(0, expanded ? MAX_SECTOR_READINGS : 8) ?? [];
  const selectedReading = visibleReadings.find((stock) => stock.symbol === activeSymbol) ?? visibleReadings[0];

  function selectSector(next: PulseSector): void {
    if (next !== sector) setExpanded(false);
    setSector(next);
  }

  return (
    <section aria-labelledby="sector-pulse-heading" className="overflow-hidden rounded-3xl border border-white/10 bg-[#0b1118]/95">
      <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-cyan-300">Understand the score</p>
            <h2 id="sector-pulse-heading" className="mt-2 text-2xl font-bold text-white">Pulse Score Readings</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">
              Explore the top {MAX_SECTOR_READINGS} available stocks per sector, ranked by Pulse.
              Pulse now blends 75% technical AMSA with 25% sector-relative fundamentals when available.
            </p>
          </div>
          <button type="button" disabled={loading} onClick={() => setRevision((value) => value + 1)}
            className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/5 disabled:opacity-40">
            {loading ? "Loading..." : "Refresh readings"}
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-[11px] text-slate-400">
          <span className="text-emerald-300">90-100 Elite</span>
          <span className="text-emerald-300">80-&lt;90 Strong</span>
          <span className="text-emerald-200">68-&lt;80 Constructive</span>
          <span className="text-amber-200">48-&lt;68 Balanced</span>
          <span className="text-rose-200">30-&lt;48 Weak</span>
          <span className="text-rose-300">0-&lt;30 Critical</span>
        </div>
      </div>

      <div role="tablist" aria-label="Stock sectors" className="flex gap-2 overflow-x-auto border-y border-white/10 px-5 py-3 sm:px-6">
        {PULSE_SECTORS.map((item, index) => (
          <button key={item} ref={(element) => { tabRefs.current[index] = element; }}
            type="button" role="tab" id={`pulse-sector-${index}`}
            aria-selected={sector === item} aria-controls="sector-pulse-panel" tabIndex={sector === item ? 0 : -1}
            onClick={() => selectSector(item)}
            onKeyDown={(event) => {
              const next = event.key === "ArrowRight" ? (index + 1) % PULSE_SECTORS.length
                : event.key === "ArrowLeft" ? (index + PULSE_SECTORS.length - 1) % PULSE_SECTORS.length
                  : event.key === "Home" ? 0 : event.key === "End" ? PULSE_SECTORS.length - 1 : null;
              if (next === null) return;
              event.preventDefault();
              selectSector(PULSE_SECTORS[next]);
              tabRefs.current[next]?.focus();
            }}
            className={`shrink-0 rounded-lg border px-3 py-2 text-xs font-semibold transition ${sector === item
              ? "border-cyan-300/35 bg-cyan-400/15 text-cyan-100"
              : "border-white/10 text-slate-400 hover:bg-white/5 hover:text-white"}`}>
            {item}
          </button>
        ))}
      </div>

      <div id="sector-pulse-panel" role="tabpanel" aria-labelledby={`pulse-sector-${PULSE_SECTORS.indexOf(sector)}`}
        aria-busy={loading} tabIndex={0}>
        {loading ? (
          <p role="status" className="p-6 text-sm text-slate-400">Reading {sector} stocks...</p>
        ) : error ? (
          <p role="alert" className="p-6 text-sm text-rose-200">{error} Use Refresh readings to retry.</p>
        ) : currentData ? (
          <>
            <div className="flex flex-wrap justify-between gap-2 px-5 py-3 text-xs text-slate-400 sm:px-6" aria-live="polite">
              <span>{visibleReadings.length} shown / {currentData.availableCount} available / {currentData.candidateCount} tracked in {sector}</span>
              <span>{session ? `${session.date} ${session.mode === "intraday" ? "intraday (provisional)" : "verified close"} · ` : ""}Checked {formatMarketTimestamp(currentData.generatedAt)} ET</span>
            </div>
            {session ? <p className="px-5 pb-3 text-xs text-slate-400 sm:px-6">
              Nasdaq, NYSE and NYSE American common stocks with confirmed listing and sector data. No market-cap minimum.
            </p> : null}
            {currentData.unavailableCount > 0 ? (
              <p role="status" className="px-5 pb-3 text-xs text-amber-200 sm:px-6">
                {currentData.unavailableCount} stock reading(s) unavailable. Rankings include available readings only.
              </p>
            ) : null}
            {currentData.readings.length ? (
              <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-245 border-collapse text-left text-sm">
                  <caption className="sr-only">Top {sector} stocks ranked by blended stock Pulse. All scores are out of 100. P/E and PEG are TTM ratios.</caption>
                  <thead className="border-y border-white/10 bg-white/[0.025] text-[10px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th scope="col" className="px-4 py-4">Rank</th>
                      <th scope="col" className="px-3 py-4">Stock</th>
                      <th scope="col" className="px-3 py-4 text-right">{session?.mode === "intraday" ? "Session Price" : "Verified Close"}</th>
                      <th scope="col" className="px-3 py-4 text-center" aria-sort="descending">Pulse / 100</th>
                      <th scope="col" className="px-3 py-4 text-center">AMSA</th>
                      <th scope="col" className="px-3 py-4 text-center">Fundamentals</th>
                      <th scope="col" className="px-3 py-4 text-right">P/E (TTM)</th>
                      <th scope="col" className="px-3 py-4 text-right">PEG (TTM)</th>
                      {PULSE_SCORE_COLUMNS.map((column) => (
                        <th key={column.key} scope="col" className="px-3 py-4 text-center">
                          <abbr title={column.description} className="cursor-help no-underline">{column.label}</abbr>
                        </th>
                      ))}
                      <th scope="col" className="px-3 py-4 text-center">Confidence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleReadings.map((stock, index) => (
                      <tr key={stock.symbol} className={`border-b border-white/[0.07] ${activeSymbol === stock.symbol ? "bg-cyan-400/[0.07]" : "hover:bg-white/[0.025]"}`}>
                        <td className="px-4 py-5 tabular-nums text-slate-500">{index + 1}</td>
                        <th scope="row" className="px-3 py-4 font-normal">
                          <button type="button" onClick={() => onSelect(stock.symbol)} aria-pressed={activeSymbol === stock.symbol}
                            className="text-left">
                            <span className="font-bold text-cyan-300 hover:underline">{stock.symbol}</span>
                            <span className="mt-1 block max-w-48 truncate text-xs text-slate-300" title={stock.company ?? stock.symbol}>{stock.company ?? stock.symbol}</span>
                          </button>
                          <span className="mt-1 block text-[10px] text-slate-500">{formatMarketTimestamp(stock.asOf)} ET</span>
                        </th>
                        <td className="px-3 py-4 text-right font-medium tabular-nums text-slate-200">
                          {stock.close === null ? "--" : stock.close.toLocaleString("en-US", { style: "currency", currency: "USD" })}
                        </td>
                        <td className="px-3 py-4 text-center">
                          <ScoreBadge score={stock.score} />
                          <span className="mt-1 block text-[10px] text-slate-400">{stock.state}</span>
                          {stock.scoring?.basis === "technical-only" ? <span className="mt-1 block text-[10px] text-amber-200">Technical only</span> : null}
                        </td>
                        <td className="px-3 py-4 text-center"><ScoreBadge score={stock.scoring?.technicalScore ?? undefined} /></td>
                        <td className="px-3 py-4 text-center">
                          <ScoreBadge score={stock.scoring?.fundamentals.score ?? undefined} />
                          {stock.scoring?.fundamentals.status === "partial" ? <span className="mt-1 block text-[10px] text-amber-200">Partial</span> : null}
                        </td>
                        {(["pe", "peg"] as const).map((key) => {
                          const metric = stock.scoring?.fundamentals.metrics.find((item) => item.key === key);
                          return <td key={key} className="px-3 py-4 text-right tabular-nums text-slate-300">
                            {metric?.value == null ? "--" : metric.value <= 0 ? "N/M" : metric.value.toFixed(2)}
                          </td>;
                        })}
                        {PULSE_SCORE_COLUMNS.map((column) => (
                          <td key={column.key} className="px-3 py-4 text-center"><ScoreBadge score={stock.components[column.key]} /></td>
                        ))}
                        <td className="px-3 py-4 text-center tabular-nums text-slate-300">{stock.confidence.toFixed(0)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {currentData.readings.length > 8 ? (
                <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
                  className="mx-5 mt-3 min-h-11 rounded-xl border border-white/15 px-4 text-sm font-semibold text-cyan-200 hover:bg-white/5">
                  {expanded ? "Show fewer stocks" : `Show more stocks (${currentData.readings.length - visibleReadings.length} more)`}
                </button>
              ) : null}
              {selectedReading ? <div className="p-5 sm:px-6">
                <p className="mb-2 text-xs text-slate-400">Select a stock above to explore its Pulse history and fundamentals.</p>
                {selectedReading.symbol === activeSymbol && <div className="mb-3">
                  <SelectedScoreChart key={selectedReading.symbol} reading={selectedReading} />
                </div>}
                <PulseScoringDetails symbol={selectedReading.symbol} scoring={selectedReading.scoring} />
              </div> : null}
              </>
            ) : (
              <p className="p-6 text-sm text-slate-400">
                No verified Pulse readings are available for {sector} in the current tracked universe.
              </p>
            )}
          </>
        ) : null}
      </div>
      <details className="border-t border-white/10 px-5 py-4 text-xs leading-6 text-slate-400 sm:px-6">
        <summary className="cursor-pointer font-semibold text-slate-200">How to read these scores</summary>
        <p className="mt-2">
          Pulse and component readings run from 0 to 100; higher means healthier conditions, including Risk Control.
          Stock Pulse is 75% confidence-adjusted technical AMSA and 25% sector-relative fundamentals.
          If fundamentals are unavailable, technical-only readings are labeled explicitly.
          Confidence measures evidence quality, not the probability of a gain.
          Intraday rankings include the current regular-session quote; closing rankings use completed daily bars.
          Fundamentals use the latest provider TTM ratios.
          This is a tracked-universe comparison, not a whole-market ranking or a buy recommendation.
          Only available readings are ranked. Missing components show --.
        </p>
        <dl className="mt-2 grid gap-x-6 sm:grid-cols-2">
          {PULSE_SCORE_COLUMNS.map((column) => (
            <div key={column.key}><dt className="inline font-semibold text-slate-300">{column.label}: </dt><dd className="inline">{column.description}</dd></div>
          ))}
        </dl>
      </details>
    </section>
  );
}
