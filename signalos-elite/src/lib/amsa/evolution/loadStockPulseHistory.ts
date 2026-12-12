import type { StockPulseScoring } from "@/lib/fundamentals/valuationScore";
import type { AMSAPulseSnapshot } from "../types";
import { distinctVerifiedStockReadings } from "./mobilePulse";

export async function loadStockPulseHistory(
  symbol: string,
  scoring: StockPulseScoring | null | undefined,
  signal: AbortSignal,
): Promise<AMSAPulseSnapshot[]> {
  const response = await fetch(`/api/amsa/evolution/stock/${encodeURIComponent(symbol)}?frequency=daily&limit=93`, {
    cache: "no-store", signal,
  });
  if (!response.ok) throw new Error("Could not load verified daily history.");
  const payload: { snapshots?: AMSAPulseSnapshot[] } = await response.json();
  if (!Array.isArray(payload.snapshots)) throw new Error("Missing daily Pulse snapshots.");
  const readings = distinctVerifiedStockReadings(payload.snapshots.filter((point) => point.entityKey === symbol));
  return scoring ? readings.slice(readings.findLastIndex((point) => point.metadata.scoringVersion !== scoring.version ||
    point.metadata.scoringBasis !== scoring.basis) + 1) : readings;
}
