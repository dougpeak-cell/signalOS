import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveCurrentStockPulse, type ResolvedCurrentStockPulse } from "@/lib/amsa/get-current-stock-pulse";
import type { SetupDiscoveryCandidate } from "@/lib/today/setupDiscovery";
import { buildSectorPulseReadings, getSectorPulseCandidates, PULSE_SECTORS } from "./sector-pulse";
import { unavailableFundamentals } from "@/lib/fundamentals/valuationScore";

const bars = Array.from({ length: 150 }, (_, index) => {
  const date = new Date("2026-01-01T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + index);
  const close = 100 + index * 0.3;
  return {
    time: date.toISOString().slice(0, 10),
    open: close - 1, high: close + 2, low: close - 2, close,
    volume: 1_000_000 + index * 1_000,
  };
});

async function reading(score: number): Promise<ResolvedCurrentStockPulse> {
  const result = await resolveCurrentStockPulse("TEST", {
    fundamentals: unavailableFundamentals("Test fixture"),
    bars, now: new Date("2026-06-01T22:00:00Z"),
  });
  return { ...result, current: { ...result.current, rawPulse: score } };
}

afterEach(() => vi.restoreAllMocks());

describe("sector Pulse readings", () => {
  it("uses the shared screener universe with at least thirty candidates in every sector and no cross-sector duplicates", () => {
    const candidates = PULSE_SECTORS.flatMap((sector) => {
      const stocks = getSectorPulseCandidates(sector);
      expect(stocks.length).toBeGreaterThanOrEqual(30);
      expect(stocks.every((stock) => stock.sector === sector)).toBe(true);
      return stocks;
    });
    expect(new Set(candidates.map((stock) => stock.ticker)).size).toBe(candidates.length);
    expect(getSectorPulseCandidates("Communication Services").some((stock) => stock.ticker === "DIS")).toBe(true);
    expect(getSectorPulseCandidates("Consumer Discretionary").some((stock) => stock.ticker === "DIS")).toBe(false);
  });

  it("evaluates the full sector before selecting the top thirty by raw Pulse, with deterministic ties", async () => {
    const base = await reading(60);
    const candidates = Array.from({ length: 35 }, (_, index) => ({
      ticker: `STK${index}`, sector: "Technology",
      score: 100 - index, conviction: 1,
    }));
    let active = 0;
    let peak = 0;
    const readPulse = vi.fn(async (symbol: string) => {
      active++;
      peak = Math.max(peak, active);
      await Promise.resolve();
      active--;
      const score = symbol === "STK34" ? 90.2 : symbol === "STK33" ? 90.1 : 70;
      return { ...base, current: { ...base.current, rawPulse: score } };
    });
    const result = await buildSectorPulseReadings(candidates, "Technology", readPulse);

    expect(readPulse).toHaveBeenCalledTimes(35);
    expect(peak).toBe(6);
    expect(result.readings).toHaveLength(30);
    expect(result.readings.map((stock) => stock.symbol)).toEqual([
      "STK34", "STK33", ...candidates.slice(0, 33).map(({ ticker }) => ticker).sort().slice(0, 28),
    ]);
    expect(result).toMatchObject({ candidateCount: 35, availableCount: 35, unavailableCount: 0 });
    expect(candidates[0].ticker).toBe("STK0");
  });

  it("normalizes sector aliases and symbols, deduplicates stocks and excludes other sectors and securities", async () => {
    const candidates: SetupDiscoveryCandidate[] = [
      { ticker: " abc ", sector: "Consumer Cyclical" },
      { ticker: "ABC", sector: "Consumer Discretionary" },
      { ticker: "OTHER", sector: "Technology" },
      { ticker: "ETF", sector: "Consumer Cyclical", isEtf: true },
      { ticker: "FUND", sector: "Consumer Cyclical", name: "Example ETF" },
      { ticker: "PREF", sector: "Consumer Cyclical", isPreferred: true },
      { ticker: "WARRANT", sector: "Consumer Cyclical", isWarrant: true },
      { ticker: "RIGHT", sector: "Consumer Cyclical", isRights: true },
      { ticker: "UNIT", sector: "Consumer Cyclical", isUnit: true },
      { ticker: "BAD SYMBOL", sector: "Consumer Cyclical" },
      { ticker: "UNKNOWN" },
    ];
    const readPulse = vi.fn(async () => reading(72));
    const result = await buildSectorPulseReadings(candidates, "Consumer Discretionary", readPulse);

    expect(readPulse).toHaveBeenCalledExactlyOnceWith("ABC");
    expect(result.readings.map((stock) => stock.symbol)).toEqual(["ABC"]);
    expect(result.candidateCount).toBe(1);
  });

  it("uses actual AMSA components and timestamps, discloses failures, and never fills missing readings", async () => {
    const base = await reading(75);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const candidates = ["GOOD", "FAIL", "INVALID", "NAN"].map((ticker) => ({
      ticker, sector: "Energy",
    }));
    const result = await buildSectorPulseReadings(candidates, "Energy", async (symbol) => {
      if (symbol === "FAIL") throw new Error("Provider unavailable");
      if (symbol === "INVALID") return { ...base, pulse: { ...base.pulse, status: "insufficient-data" } };
      if (symbol === "NAN") return { ...base, current: { ...base.current, rawPulse: NaN } };
      return {
        ...base,
        pulse: {
          ...base.pulse,
          components: base.pulse.components.map((component) => component.component === "trend"
            ? { ...component, score: 98, status: "ready" }
            : { ...component, score: null, status: "insufficient-data" }),
        },
      };
    });

    expect(result).toMatchObject({ candidateCount: 4, availableCount: 1, unavailableCount: 3 });
    expect(result.readings).toHaveLength(1);
    expect(result.readings[0]).toMatchObject({
      symbol: "GOOD", score: 75, components: { trend: 98 },
      asOf: base.current.asOf, close: base.pulse.currentPrice, confidence: base.current.confidence,
    });
    expect(result.readings[0].components.volume).toBeUndefined();
    expect(log).toHaveBeenCalledTimes(3);
  });

  it("returns an explicit empty sector without requesting invented example stocks", async () => {
    const readPulse = vi.fn();
    const result = await buildSectorPulseReadings([], "Utilities", readPulse);
    expect(result).toMatchObject({
      sector: "Utilities", candidateCount: 0, availableCount: 0, unavailableCount: 0, readings: [],
    });
    expect(readPulse).not.toHaveBeenCalled();
  });
});
