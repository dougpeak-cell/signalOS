import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchFmpRows, FmpDataError } from "@/lib/experts/fmpClient";
import { loadAnalystIntelligence } from "@/lib/experts/analystIntelligence";

vi.mock("@/lib/experts/fmpClient", async (original) => ({
  ...await original<typeof import("@/lib/experts/fmpClient")>(),
  fetchFmpRows: vi.fn(),
}));

const now = new Date("2026-11-30T20:00:00Z");

describe("Analyst Intelligence", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("counts unique actions over exactly 30 days and selects the closest upcoming fiscal year", async () => {
    const upgrade = { symbol: "AAPL", date: "2026-11-01", action: "upgrade", gradingCompany: "A" };
    vi.mocked(fetchFmpRows).mockImplementation(async (path) => {
      switch (path) {
        case "grades-consensus":
          return [{ symbol: "AAPL", consensus: "Buy", strongBuy: 1, buy: 4, hold: 2, sell: 0, strongSell: 0 }];
        case "price-target-consensus": return [{ symbol: "AAPL", targetConsensus: 120 }];
        case "quote": return [{ symbol: "AAPL", price: 100, timestamp: now.getTime() / 1000 }];
        case "grades": return [
          upgrade, upgrade, { ...upgrade, gradingCompany: "B" },
          { ...upgrade, date: "2026-11-30", action: "downgrade" },
          { ...upgrade, date: "2026-10-31" }, { ...upgrade, date: "2026-12-01" },
          { ...upgrade, symbol: "MSFT", action: "downgrade" },
        ];
        case "analyst-estimates": return [
          { symbol: "AAPL", date: "2028-09-30", epsAvg: 15 },
          { symbol: "AAPL", date: "2026-09-30", epsAvg: 9 },
          { symbol: "AAPL", date: "2027-09-30", epsAvg: 12 },
        ];
        default: throw new Error(`Unexpected source ${path}`);
      }
    });
    const feed = await loadAnalystIntelligence("AAPL", now);
    expect(feed.activity).toEqual({ from: "2026-11-01", through: "2026-11-30", upgrades: 2, downgrades: 1 });
    expect(feed.upside).toBe(20);
    expect(feed.estimate).toEqual({ date: "2027-09-30", eps: 12, revenue: null });
  });

  it("retains available evidence without treating missing coverage as zero or using another ticker's quote", async () => {
    vi.mocked(fetchFmpRows).mockImplementation(async (path) => {
      if (path === "grades") throw new FmpDataError("Unavailable");
      if (path === "quote") return [{ symbol: "MSFT", price: 100, timestamp: now.getTime() / 1000 }];
      if (path === "analyst-estimates") return [{ symbol: "AAPL", date: "2027-09-30", epsAvg: -1 }];
      return [];
    });
    const feed = await loadAnalystIntelligence("AAPL", now);
    expect(feed).toMatchObject({ quote: null, activity: null, rating: null, upside: null, estimate: { eps: -1 } });
  });

  it("rejects invalid symbols before contacting providers", async () => {
    await expect(loadAnalystIntelligence("../bad", now)).rejects.toThrow("Invalid");
    expect(fetchFmpRows).not.toHaveBeenCalled();
  });
});
