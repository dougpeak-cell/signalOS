import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchFmpRows } from "@/lib/experts/fmpClient";
import { VALUATION_METRICS } from "./valuationScore";

vi.mock("@/lib/experts/fmpClient", () => ({ fetchFmpRows: vi.fn() }));
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});
afterEach(() => vi.restoreAllMocks());

describe("stock fundamentals provider", () => {
  it("uses supported TTM fields, excludes the stock from peer medians and shares sector requests", async () => {
    vi.mocked(fetchFmpRows).mockImplementation(async (_path, { symbol }) => [
      Object.fromEntries(VALUATION_METRICS.map(({ field }) => [field, symbol === "NVDA" ? 10 : 20])),
    ]);
    const { loadStockFundamentals } = await import("./loadStockFundamentals");
    const first = loadStockFundamentals(" nvda ");
    expect(loadStockFundamentals("NVDA")).toBe(first);
    const assessment = await first;
    expect(assessment.score).toBe(100);
    expect(assessment.metrics.every((metric) => metric.peerCount === 20 && metric.sectorMedian === 20)).toBe(true);
    const requests = vi.mocked(fetchFmpRows).mock.calls.length;
    await loadStockFundamentals("AAPL");
    expect(fetchFmpRows).toHaveBeenCalledTimes(requests);
    expect(assessment.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("discloses a provider outage without fabricated neutral scores or immediate request storms", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(fetchFmpRows).mockRejectedValue(new Error("Provider rate limited"));
    const { loadStockFundamentals } = await import("./loadStockFundamentals");
    const assessment = await loadStockFundamentals("NVDA");
    expect(assessment).toMatchObject({ score: null, status: "unavailable", coveragePercent: 0 });
    expect(assessment.warning).toContain("provider");
    const requests = vi.mocked(fetchFmpRows).mock.calls.length;
    await loadStockFundamentals("AAPL");
    expect(fetchFmpRows).toHaveBeenCalledTimes(requests);
  });

  it("resolves an unlisted stock's provider sector before comparing with the shared peer universe", async () => {
    vi.mocked(fetchFmpRows).mockImplementation(async (path, { symbol }) => path === "profile"
      ? [{ sector: "Health Care" }]
      : [Object.fromEntries(VALUATION_METRICS.map(({ field }) => [field, symbol === "EXAMPLE" ? 10 : 20]))]);
    const { loadStockFundamentals } = await import("./loadStockFundamentals");
    const assessment = await loadStockFundamentals("EXAMPLE");
    expect(assessment).toMatchObject({ sector: "Healthcare", score: 100, status: "complete" });
    expect(assessment.metrics.every((metric) => metric.peerCount === 20)).toBe(true);
  });
});
