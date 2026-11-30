import { describe, expect, it } from "vitest";
import { scoreFundamentalValuation, type ValuationRatios } from "./valuationScore";

const ratios = (value: number | null): ValuationRatios => ({
  pe: value, peg: value, evEbitda: value, priceSales: value, priceBook: value, priceCashFlow: value,
});
const peers = Array.from({ length: 7 }, () => ratios(20));
const retrievedAt = "2026-11-30T21:00:00Z";

describe("sector-relative fundamentals valuation", () => {
  it("scores half, median and double peer multiples at exactly 100, 50 and 0", () => {
    for (const [multiple, expected] of [[10, 100], [20, 50], [40, 0], [1, 100], [1000, 0]]) {
      const result = scoreFundamentalValuation(ratios(multiple), peers, "Technology", retrievedAt);
      expect(result.score).toBe(expected);
      expect(result.status).toBe("complete");
      expect(result.metrics.every((metric) => metric.peerCount === 7)).toBe(true);
    }
  });

  it("excludes non-positive P/E and PEG rather than rewarding losses or shrinking earnings", () => {
    const result = scoreFundamentalValuation({ ...ratios(20), pe: -5, peg: 0 }, peers, "Technology", retrievedAt);
    expect(result.score).toBe(50);
    expect(result.status).toBe("partial");
    expect(result.coveragePercent).toBe(45);
    expect(result.metrics.slice(0, 2).every((metric) =>
      metric.status === "not-meaningful" && metric.score === null)).toBe(true);
  });

  it("requires five meaningful peers per metric and is robust to a single outlier", () => {
    expect(scoreFundamentalValuation(ratios(20), [...peers, ratios(1_000_000)], "Technology", retrievedAt).score).toBe(50);
    const result = scoreFundamentalValuation(ratios(10),
      [...peers.slice(0, 4), ratios(-10), ratios(NaN), ratios(null)], "Technology", retrievedAt);
    expect(result.score).toBeNull();
    expect(result.metrics.every((metric) => metric.status === "insufficient-peers")).toBe(true);
  });

  it("normalizes available weights without neutral defaults and requires minimum coverage", () => {
    const result = scoreFundamentalValuation({ ...ratios(null), pe: 10, peg: 20 }, peers, "Technology", retrievedAt);
    expect(result.coveragePercent).toBe(55);
    expect(result.score).toBe(77.3);
    expect(result.metrics.find((metric) => metric.key === "evEbitda")?.score).toBeNull();
    expect(scoreFundamentalValuation({ ...ratios(null), pe: 10 }, peers, "Technology", retrievedAt).score).toBeNull();
    expect(scoreFundamentalValuation(ratios(null), peers, "Technology", retrievedAt).score).toBeNull();
  });
});
