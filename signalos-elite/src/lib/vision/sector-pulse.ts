import type { ResolvedCurrentStockPulse } from "@/lib/amsa/get-current-stock-pulse";
import type { AMSAComponentName, AMSAState } from "@/lib/amsa/types";
import { resolveSector, type NormalizedSector } from "@/lib/market/resolve-sector";
import { COMPANY_NAMES, SECTOR_STOCKS } from "@/lib/screenerSectorUniverse";
import type { SetupDiscoveryCandidate } from "@/lib/today/setupDiscovery";
import type { StockPulseScoring } from "@/lib/fundamentals/valuationScore";

export const PULSE_SECTORS = [
  "Technology", "Communication Services", "Consumer Discretionary",
  "Consumer Staples", "Energy", "Financials", "Healthcare", "Industrials",
  "Materials", "Real Estate", "Utilities",
] as const satisfies readonly NormalizedSector[];

export type PulseSector = (typeof PULSE_SECTORS)[number];

export const PULSE_SCORE_COLUMNS = [
  { key: "movingAverage", label: "MA Alignment", description: "Price alignment with short- and long-term moving averages." },
  { key: "trend", label: "Trend", description: "The strength and consistency of the price trend." },
  { key: "volume", label: "Volume", description: "Volume participation supporting the price move." },
  { key: "range", label: "Range", description: "Price position and behavior within its trading range." },
  { key: "risk", label: "Risk Control", description: "Higher scores indicate healthier, better-controlled risk." },
] as const satisfies readonly { key: AMSAComponentName; label: string; description: string }[];

export type SectorPulseReading = {
  scoring?: StockPulseScoring;
  symbol: string;
  company: string | null;
  score: number;
  state: AMSAState;
  confidence: number;
  close: number | null;
  asOf: string;
  components: Partial<Record<AMSAComponentName, number>>;
};

export type SectorPulseReadings = {
  sector: PulseSector;
  generatedAt: string;
  candidateCount: number;
  availableCount: number;
  unavailableCount: number;
  readings: SectorPulseReading[];
};

export function getSectorPulseCandidates(sector: PulseSector): SetupDiscoveryCandidate[] {
  const candidates = new Map<string, SetupDiscoveryCandidate>();
  for (const stockSector of PULSE_SECTORS) {
    for (const ticker of SECTOR_STOCKS[stockSector]) {
      if (!candidates.has(ticker)) {
        candidates.set(ticker, {
          ticker, name: COMPANY_NAMES[ticker] ?? null, sector: stockSector,
        });
      }
    }
  }
  return [...candidates.values()].filter((candidate) => candidate.sector === sector);
}

export async function buildSectorPulseReadings(
  candidates: SetupDiscoveryCandidate[],
  sector: PulseSector,
  readPulse: (symbol: string) => Promise<ResolvedCurrentStockPulse>,
): Promise<SectorPulseReadings> {
  const eligible = new Map<string, SetupDiscoveryCandidate>();
  for (const candidate of candidates) {
    const symbol = candidate.ticker.trim().toUpperCase();
    if (
      !/^[A-Z][A-Z0-9.-]{0,11}$/.test(symbol) ||
      candidate.isEtf || candidate.isWarrant || candidate.isPreferred ||
      candidate.isRights || candidate.isUnit ||
      /\b(ETF|ETN|Fund|Warrants?|Preferred|Units?)\b/i.test(candidate.name ?? "") ||
      resolveSector({ symbol, sector: candidate.sector }) !== sector
    ) continue;
    eligible.set(symbol, candidate);
  }

  const entries = [...eligible.entries()];
  const readings: SectorPulseReading[] = [];
  for (let index = 0; index < entries.length; index += 6) {
    const batch = entries.slice(index, index + 6);
    const results = await Promise.allSettled(batch.map(([symbol]) => readPulse(symbol)));
    results.forEach((result, offset) => {
      const [symbol, candidate] = batch[offset];
      if (result.status === "rejected") {
        console.error("Sector Pulse reading unavailable", { symbol, error: result.reason });
        return;
      }
      const { current, pulse } = result.value;
      if (
        !["ready", "partial"].includes(pulse.status) ||
        !Number.isFinite(current.rawPulse) ||
        current.rawPulse < 0 || current.rawPulse > 100
      ) {
        console.error("Sector Pulse reading invalid", { symbol, status: pulse.status });
        return;
      }
      const components: SectorPulseReading["components"] = {};
      for (const component of pulse.components) {
        if (
          component.score !== null && Number.isFinite(component.score) &&
          ["ready", "partial"].includes(component.status)
        ) components[component.component] = component.score;
      }
      readings.push({
        scoring: pulse.scoring,
        symbol,
        company: candidate.name ?? null,
        score: current.rawPulse,
        state: current.label,
        confidence: current.confidence,
        close: pulse.currentPrice,
        asOf: current.asOf,
        components,
      });
    });
  }
  readings.sort((first, second) =>
    second.score - first.score || first.symbol.localeCompare(second.symbol),
  );
  return {
    sector,
    generatedAt: new Date().toISOString(),
    candidateCount: entries.length,
    availableCount: readings.length,
    unavailableCount: entries.length - readings.length,
    readings: readings.slice(0, 8),
  };
}
