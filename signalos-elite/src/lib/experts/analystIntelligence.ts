import { fetchFmpRows, FmpDataError, type FmpRow } from "@/lib/experts/fmpClient";
import { isDate } from "@/lib/experts/hedgeFundInvestments";
import { loadAnalystRating, summarizeRatingActivity } from "@/lib/experts/loadResearchAlignment";
import { calcUpsidePct } from "@/lib/experts/ranking";
import type { AnalystRating, AnalystResearch } from "@/lib/experts/researchAlignment";
import { isAnalystRatingSymbol } from "@/lib/tickerAliases";

export type AnalystIntelligence = {
  symbol: string;
  rating: AnalystRating | null;
  quote: { price: number; asOf: string } | null;
  upside: number | null;
  activity: AnalystResearch["ratingActivity"];
  estimate: { date: string; eps: number | null; revenue: number | null } | null;
};

function numeric(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

async function available<T>(source: string, request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    if (!(error instanceof FmpDataError)) throw error;
    console.warn(`Analyst Intelligence: ${source} unavailable.`, error.message);
    return null;
  }
}

function readQuote(row: FmpRow | undefined, now: Date): AnalystIntelligence["quote"] {
  const price = numeric(row?.price);
  const timestamp = numeric(row?.timestamp);
  if (!price || price < 0 || !timestamp || timestamp < 0 || timestamp * 1000 > now.getTime()) return null;
  return { price, asOf: new Date(timestamp * 1000).toISOString() };
}

export type AnalystObservation = Pick<AnalystIntelligence, "symbol" | "rating" | "estimate">;

export async function loadAnalystObservation(symbol: string, now: Date): Promise<AnalystObservation> {
  if (!isAnalystRatingSymbol(symbol)) throw new Error("Invalid analyst intelligence symbol.");
  const through = now.toISOString().slice(0, 10);
  const [rating, estimates] = await Promise.all([
    available("consensus", loadAnalystRating(symbol)),
    available("estimates", fetchFmpRows("analyst-estimates", { symbol, period: "annual", limit: "10" }, 900)),
  ]);
  const next = estimates?.filter((row) => row.symbol === symbol && isDate(row.date) && row.date > through)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))[0];
  return {
    symbol, rating,
    estimate: next ? { date: String(next.date), eps: numeric(next.epsAvg), revenue: numeric(next.revenueAvg) } : null,
  };
}

export async function loadAnalystIntelligence(symbol: string, now = new Date()): Promise<AnalystIntelligence> {
  if (!isAnalystRatingSymbol(symbol)) throw new Error("Invalid analyst intelligence symbol.");
  const through = now.toISOString().slice(0, 10);
  const from = new Date(now.getTime() - 29 * 86_400_000).toISOString().slice(0, 10);
  const [observation, quotes, grades] = await Promise.all([
    loadAnalystObservation(symbol, now),
    available("quote", fetchFmpRows("quote", { symbol }, 30)),
    available("rating activity", fetchFmpRows("grades", { symbol }, 900)),
  ]);
  const quote = readQuote(quotes?.find((row) => row.symbol === symbol), now);
  const dated = grades?.filter((row) =>
    row.symbol === symbol && isDate(row.date) && row.date <= through && typeof row.action === "string" && row.action.trim()
  );
  const target = observation.rating?.targetConsensus;
  return {
    ...observation, quote,
    upside: quote && target != null && target > 0 ? calcUpsidePct(quote.price, target) : null,
    activity: dated?.length ? summarizeRatingActivity(dated, symbol, from, through) : null,
  };
}
