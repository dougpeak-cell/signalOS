import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ tier: vi.fn(), fetchRows: vi.fn() }));
vi.mock("@/lib/screenerAccess", () => ({ getScreenerAccessTier: mocks.tier }));
vi.mock("@/lib/experts/fmpClient", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/experts/fmpClient")>(),
  fetchFmpRows: mocks.fetchRows,
}));

import { FmpDataError } from "@/lib/experts/fmpClient";
import { GET } from "./route";

function request(symbol: string): Request {
  return new Request(`https://signalos.test/api/screener/analyst-rating?symbol=${encodeURIComponent(symbol)}`);
}

describe("Screener analyst rating", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.tier.mockResolvedValue("smart");
    mocks.fetchRows.mockImplementation(async (path: string) => {
      if (path === "grades-consensus") {
        return [{ symbol: "NVDA", consensus: "Buy", strongBuy: 10, buy: 34, hold: 12, sell: 0, strongSell: 0 }];
      }
      if (path === "price-target-consensus") {
        return [{ symbol: "NVDA", targetConsensus: 648.38, targetLow: 470, targetHigh: 900 }];
      }
      throw new Error("Unexpected data source");
    });
  });

  it("does not fetch data for invalid symbols or Free users", async () => {
    expect((await GET(request("../bad"))).status).toBe(400);
    expect(mocks.tier).not.toHaveBeenCalled();
    mocks.tier.mockResolvedValue("free");
    expect((await GET(request("NVDA"))).status).toBe(403);
    expect(mocks.fetchRows).not.toHaveBeenCalled();
  });

  it.each(["smart", "pro"])("returns only the summary fields for %s", async (tier) => {
    mocks.tier.mockResolvedValue(tier);
    const response = await GET(request("nvda"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      rating: { consensus: "Buy", buy: 44, hold: 12, sell: 0, targetConsensus: 648.38, targetLow: 470, targetHigh: 900 },
    });
    expect(mocks.fetchRows.mock.calls.map(([path]) => path)).toEqual(["grades-consensus", "price-target-consensus"]);
  });

  it("reports missing targets without inventing values", async () => {
    mocks.fetchRows.mockResolvedValueOnce([
      { symbol: "NVDA", consensus: "Sell", strongBuy: 0, buy: 0, hold: 3, sell: 2, strongSell: 4 },
    ]).mockRejectedValueOnce(new FmpDataError("Targets unavailable"));
    const response = await GET(request("NVDA"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      rating: { consensus: "Sell", buy: 0, hold: 3, sell: 6, targetConsensus: null, targetLow: null, targetHigh: null },
    });
  });
});
