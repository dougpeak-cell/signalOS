import { fetchFmpRows } from "@/lib/experts/fmpClient";
import { marketNumber } from "@/lib/market/fmpData";
import { normalizeSector } from "@/lib/market/resolve-sector";
import { SECTOR_STOCKS } from "@/lib/screenerSectorUniverse";
import {
  scoreFundamentalValuation, unavailableFundamentals, VALUATION_METRICS,
  type FundamentalAssessment, type ValuationRatios,
} from "./valuationScore";

const SECTORS = [
  "Technology", "Communication Services", "Consumer Discretionary", "Consumer Staples",
  "Energy", "Financials", "Healthcare", "Industrials", "Materials", "Real Estate", "Utilities",
];
const TTL_MS = 15 * 60_000;
type RatioResult = { ratios: ValuationRatios; failed: boolean; retrievedAt: string };
type CacheEntry<T> = { expiresAt: number; value: Promise<T> };
const ratioCache = new Map<string, CacheEntry<RatioResult>>();
const sectorCache = new Map<string, CacheEntry<Map<string, RatioResult>>>();
const assessmentCache = new Map<string, CacheEntry<FundamentalAssessment>>();

function loadRatios(symbol: string, signal = AbortSignal.timeout(4_000)): Promise<RatioResult> {
  const cached = ratioCache.get(symbol);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const value = (async (): Promise<RatioResult> => {
    try {
      const [row] = await fetchFmpRows("ratios-ttm", { symbol }, 900, { signal });
      return {
        ratios: Object.fromEntries(VALUATION_METRICS.map((metric) =>
          [metric.key, marketNumber(row?.[metric.field])])) as ValuationRatios,
        failed: false,
        retrievedAt: new Date().toISOString(),
      };
    } catch (error) {
      console.error("Fundamental ratios unavailable", { symbol, error: error instanceof Error ? error.message : "Provider failure" });
      const entry = ratioCache.get(symbol);
      if (entry) entry.expiresAt = Date.now() + 60_000;
      return {
        ratios: Object.fromEntries(VALUATION_METRICS.map(({ key }) => [key, null])) as ValuationRatios,
        failed: true,
        retrievedAt: new Date().toISOString(),
      };
    }
  })();
  ratioCache.set(symbol, { expiresAt: Date.now() + TTL_MS, value });
  return value;
}

function loadSector(sector: string): Promise<Map<string, RatioResult>> {
  const cached = sectorCache.get(sector);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const value = (async () => {
    const entries: Array<readonly [string, RatioResult]> = [];
    const symbols = SECTOR_STOCKS[sector];
    const signal = AbortSignal.timeout(10_000);
    for (let index = 0; index < symbols.length; index += 3) {
      if (signal.aborted) break;
      entries.push(...await Promise.all(symbols.slice(index, index + 3).map(async (symbol) =>
        [symbol, await loadRatios(symbol, signal)] as const)));
    }
    const result = new Map(entries);
    if (entries.length < symbols.length || entries.some(([, row]) => row.failed)) {
      const entry = sectorCache.get(sector);
      if (entry) entry.expiresAt = Date.now() + 60_000;
    }
    return result;
  })();
  sectorCache.set(sector, { expiresAt: Date.now() + TTL_MS, value });
  return value;
}

export function loadStockFundamentals(symbol: string, listedSector?: string): Promise<FundamentalAssessment> {
  const normalized = symbol.trim().toUpperCase();
  const cached = assessmentCache.get(normalized);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const value = (async (): Promise<FundamentalAssessment> => {
    try {
      let sector: string | undefined = SECTORS.find((name) => SECTOR_STOCKS[name].includes(normalized))
        ?? SECTORS.find((name) => name === listedSector);
      if (!sector) {
        const [profile] = await fetchFmpRows("profile", { symbol: normalized }, 900, { signal: AbortSignal.timeout(4_000) });
        const normalizedSector = normalizeSector(typeof profile?.sector === "string" ? profile.sector : null);
        sector = normalizedSector === "Unclassified" ? undefined : normalizedSector;
      }
      if (!sector) return unavailableFundamentals("No supported sector peer group is available.");
      const peers = await loadSector(sector);
      const own = peers.get(normalized) ?? await loadRatios(normalized);
      return scoreFundamentalValuation(
        own.ratios,
        [...peers.entries()].filter(([ticker]) => ticker !== normalized).map(([, row]) => row.ratios),
        sector, own.retrievedAt,
        own.failed ? "Fundamentals provider is unavailable for this stock."
          : peers.size < SECTOR_STOCKS[sector].length || [...peers.values()].some((row) => row.failed)
            ? "Some sector peer ratios are unavailable." : null,
      );
    } catch (error) {
      console.error("Fundamentals assessment unavailable", { symbol: normalized, error: error instanceof Error ? error.message : "Provider failure" });
      return unavailableFundamentals("Fundamentals could not be retrieved from the provider.");
    }
  })();
  assessmentCache.set(normalized, { expiresAt: Date.now() + TTL_MS, value });
  void value.then((assessment) => {
    if (assessment.status !== "complete") {
      const entry = assessmentCache.get(normalized);
      if (entry?.value === value) entry.expiresAt = Date.now() + 60_000;
    }
  });
  return value;
}
