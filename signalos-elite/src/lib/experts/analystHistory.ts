import { loadAnalystObservation, type AnalystObservation } from "@/lib/experts/analystIntelligence";
import { fetchFmpRows, FmpDataError } from "@/lib/experts/fmpClient";
import { isDate } from "@/lib/experts/hedgeFundInvestments";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { isAnalystRatingSymbol } from "@/lib/tickerAliases";

const DAILY_LIMIT = 50;
const HISTORY_DAYS = 30;

function cutoff(now: Date): Date {
  return new Date(now.getTime() - HISTORY_DAYS * 86_400_000);
}

export function selectAnalystSymbols(configured: string[], recent: string[]): string[] {
  const symbols = [...configured, ...recent].map((value) => value.trim().toUpperCase());
  return [...new Set(symbols.filter(isAnalystRatingSymbol))].slice(0, DAILY_LIMIT);
}

function positive(value: number | null | undefined): number | null {
  return value != null && value > 0 ? value : null;
}

function snapshotRow({ symbol, rating, estimate }: AnalystObservation) {
  if (!rating && estimate?.eps == null && estimate?.revenue == null) return null;
  return {
    symbol,
    consensus: rating?.consensus ?? null,
    buy_count: rating?.buy ?? null,
    hold_count: rating?.hold ?? null,
    sell_count: rating?.sell ?? null,
    target_consensus: positive(rating?.targetConsensus),
    target_low: positive(rating?.targetLow),
    target_high: positive(rating?.targetHigh),
    fiscal_end: estimate?.date ?? null,
    eps: estimate?.eps ?? null,
    revenue: estimate?.revenue ?? null,
  };
}

export async function registerAnalystInterest(symbol: string): Promise<void> {
  try {
    const { error } = await createSupabaseAdminClient().from("analyst_research_interest")
      .upsert({ symbol, last_requested_at: new Date().toISOString() }, { onConflict: "symbol" });
    if (error) throw error;
  } catch (error) {
    console.error("Unable to register analyst history coverage.", error);
  }
}

export async function collectAnalystHistory(now = new Date()): Promise<{
  selected: number; saved: number; existing: number; partial: number; failed: string[];
}> {
  const db = createSupabaseAdminClient();
  const configured = (process.env.ANALYST_DAILY_SYMBOLS ?? process.env.UNIVERSE_TICKERS ?? "").split(",");
  const recent = await db.from("analyst_research_interest").select("symbol")
    .gte("last_requested_at", cutoff(now).toISOString())
    .order("last_requested_at", { ascending: false }).order("symbol").limit(DAILY_LIMIT);
  if (recent.error) throw recent.error;
  const symbols = selectAnalystSymbols(configured, recent.data.map((row) => row.symbol));
  const result = { selected: symbols.length, saved: 0, existing: 0, partial: 0, failed: [] as string[] };
  if (!symbols.length) return result;
  const existing = await db.from("analyst_daily_snapshots").select("symbol")
    .eq("observed_on", now.toISOString().slice(0, 10)).in("symbol", symbols);
  if (existing.error) throw existing.error;
  const recorded = new Set(existing.data.map((row) => row.symbol));
  result.existing = recorded.size;
  const pending = symbols.filter((symbol) => !recorded.has(symbol));
  for (let offset = 0; offset < pending.length; offset += 5) {
    await Promise.all(pending.slice(offset, offset + 5).map(async (symbol) => {
      try {
        const row = snapshotRow(await loadAnalystObservation(symbol, now));
        if (!row) throw new Error("No verified analyst data.");
        const { data, error } = await db.from("analyst_daily_snapshots")
          .upsert(row, { onConflict: "symbol,observed_on", ignoreDuplicates: true }).select("symbol");
        if (error) throw error;
        if (!data.length) {
          result.existing++;
          return;
        }
        result.saved++;
        if (row.consensus == null || row.target_consensus == null || row.eps == null || row.revenue == null) result.partial++;
      } catch (error) {
        console.error("Daily analyst snapshot failed.", symbol, error);
        result.failed.push(symbol);
      }
    }));
  }
  return result;
}

type PriorReading = {
  observed_on: string;
  consensus: string | null;
  target_consensus: number | null;
  fiscal_end: string | null;
  eps: number | null;
  revenue: number | null;
};

type Revision = { since: string; previous: number; current: number; percent: number | null };
export type AnalystRevisions = {
  consensus: { since: string; previous: string; current: string } | null;
  target: Revision | null;
  eps: Revision | null;
  revenue: Revision | null;
  splitWarning: string | null;
};

export function compareAnalystHistory(
  current: AnalystObservation, history: PriorReading[], splitDate: string | null, splitVerified: boolean
): AnalystRevisions {
  const { rating, estimate } = current;
  const prior = history.find((row) => row.consensus);
  const perShare = splitVerified ? history.filter((row) => !splitDate || row.observed_on > splitDate) : [];
  function revision(
    rows: PriorReading[], field: "target_consensus" | "eps" | "revenue", value: number | null | undefined
  ): Revision | null {
    if (value == null) return null;
    const row = rows.find((item) => item[field] != null &&
      (field === "target_consensus" || item.fiscal_end === estimate?.date));
    const previous = row?.[field];
    if (!row || previous == null) return null;
    return {
      since: row.observed_on, previous, current: value,
      percent: previous > 0 && value >= 0 ? ((value - previous) / previous) * 100 : null,
    };
  }
  return {
    consensus: rating && prior?.consensus
      ? { since: prior.observed_on, previous: prior.consensus, current: rating.consensus } : null,
    target: revision(perShare, "target_consensus", positive(rating?.targetConsensus)),
    eps: revision(perShare, "eps", estimate?.eps),
    revenue: revision(history, "revenue", estimate?.revenue),
    splitWarning: !splitVerified ? "Split history unavailable. Per-share comparisons are paused."
      : splitDate ? `Target and EPS comparisons exclude observations through the ${splitDate} split.` : null,
  };
}

export async function loadAnalystRevisions(current: AnalystObservation, now: Date): Promise<AnalystRevisions | null> {
  const today = now.toISOString().slice(0, 10);
  const { data, error } = await createSupabaseAdminClient().from("analyst_daily_snapshots")
    .select("observed_on, consensus, target_consensus, fiscal_end, eps, revenue")
    .eq("symbol", current.symbol).gte("observed_on", cutoff(now).toISOString().slice(0, 10))
    .lt("observed_on", today).order("observed_on").returns<PriorReading[]>();
  if (error) throw error;
  if (!data.length) return null;
  try {
    const splits = await fetchFmpRows("splits", { symbol: current.symbol }, 3600);
    if (splits.some((row) => !isDate(row.date) || (row.symbol != null && row.symbol !== current.symbol))) {
      throw new FmpDataError("Unexpected split history.");
    }
    const split = splits.map((row) => String(row.date)).filter((date) => date >= data[0].observed_on && date <= today)
      .sort().at(-1);
    return compareAnalystHistory(current, data, split ?? null, true);
  } catch (error) {
    if (!(error instanceof FmpDataError)) throw error;
    console.warn("Analyst split history unavailable.", error.message);
    return compareAnalystHistory(current, data, null, false);
  }
}
