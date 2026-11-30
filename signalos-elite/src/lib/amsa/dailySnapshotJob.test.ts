import { describe, expect, it, vi } from "vitest";
import type { AMSAPulseSnapshot } from "./types";
import { processDailyPulseSnapshots } from "./dailySnapshotJob";
import { loadStockFundamentals } from "@/lib/fundamentals/loadStockFundamentals";
import { scoreFundamentalValuation, type ValuationRatios } from "@/lib/fundamentals/valuationScore";

vi.mock("@/lib/fundamentals/loadStockFundamentals", () => ({ loadStockFundamentals: vi.fn() }));

function snapshot(sessionDate: string): AMSAPulseSnapshot {
  return {
    entityType: "stock",
    entityKey: "DLR",
    score: 70,
    confidence: 80,
    components: [],
    reasons: [],
    warnings: [],
    metadata: { verified: true, sessionDate },
    sourceUpdatedAt: `${sessionDate}T00:00:00.000Z`,
    calculatedAt: `${sessionDate}T21:00:00.000Z`,
    frequency: "daily",
  };
}

describe("processDailyPulseSnapshots", () => {
  it("never applies today's fundamentals to historical backfills", async () => {
    const ratios: ValuationRatios = { pe: 20, peg: 2, evEbitda: 10, priceSales: 3, priceBook: 2, priceCashFlow: 15 };
    vi.mocked(loadStockFundamentals).mockResolvedValue(
      scoreFundamentalValuation(ratios, Array(6).fill(ratios), "Technology", "2026-11-30T22:00:00Z"),
    );
    const bars = Array.from({ length: 150 }, (_, index) => {
      const date = new Date("2026-06-01T00:00:00Z");
      date.setUTCDate(date.getUTCDate() + index);
      return { date: date.toISOString().slice(0, 10), open: 100, high: 102, low: 99, close: 101, volume: 1_000_000 };
    });
    bars.push({ ...bars[0], date: "2026-11-27" }, { ...bars[0], date: "2026-11-30" });
    const written: AMSAPulseSnapshot[] = [];
    await processDailyPulseSnapshots(["AAPL"], {
      backfillSessions: 2,
      dependencies: {
        now: new Date("2026-11-30T22:30:00Z"),
        loadHistory: async () => bars,
        loadExistingSnapshots: async () => [],
        writeSnapshot: async (value) => { written.push(value); },
      },
    });
    expect(written.map((value) => value.metadata.scoringVersion)).toEqual([
      "amsa-technical-v1", "amsa-fundamentals-v2",
    ]);
    expect(loadStockFundamentals).toHaveBeenCalledExactlyOnceWith("AAPL");
  });

  it("backfills only a missed completed session and is idempotent", async () => {
    const stored = [snapshot("2026-07-24"), snapshot("2026-07-28")];
    const writeSnapshot = vi.fn(async (next: AMSAPulseSnapshot) => {
      stored.push(next);
    });
    const dependencies = {
      now: new Date("2026-07-29T14:00:00.000Z"),
      loadHistory: vi.fn(async () => [
        { date: "2026-07-24", open: 1, high: 1, low: 1, close: 1, volume: 1 },
        { date: "2026-07-27", open: 1, high: 1, low: 1, close: 1, volume: 1 },
        { date: "2026-07-28", open: 1, high: 1, low: 1, close: 1, volume: 1 },
        { date: "2026-07-29", open: 1, high: 1, low: 1, close: 1, volume: 1 },
      ]),
      loadExistingSnapshots: vi.fn(async () => [...stored]),
      writeSnapshot,
      buildSnapshot: vi.fn((_symbol: string, _bars: unknown[], sessionDate: string) =>
        snapshot(sessionDate)),
    };

    const firstRun = await processDailyPulseSnapshots(["DLR"], {
      backfillSessions: 30,
      dependencies,
    });
    const secondRun = await processDailyPulseSnapshots(["DLR"], {
      backfillSessions: 30,
      dependencies,
    });

    expect(firstRun.filter((outcome) => outcome.saved)).toEqual([
      expect.objectContaining({ symbol: "DLR", sessionDate: "2026-07-27" }),
    ]);
    expect(secondRun.every((outcome) => outcome.reason === "already_exists")).toBe(true);
    expect(writeSnapshot).toHaveBeenCalledTimes(1);
  });
});