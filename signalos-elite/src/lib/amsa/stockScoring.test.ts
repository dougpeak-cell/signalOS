import { describe, expect, it } from "vitest";
import { scoreFundamentalValuation, unavailableFundamentals, type ValuationRatios } from "@/lib/fundamentals/valuationScore";
import { calculateStockPulse } from "./engine";
import { blendStockPulse } from "./stockScoring";

const ratios = (value: number): ValuationRatios => ({
  pe: value, peg: value, evEbitda: value, priceSales: value, priceBook: value, priceCashFlow: value,
});

describe("global stock Pulse blend", () => {
  it("applies exactly 75% technical and 25% fundamentals and recomputes labels", () => {
    const technical = { ...calculateStockPulse([], { symbol: "TEST" }), score: 80 };
    const fundamentals = scoreFundamentalValuation(ratios(20), Array(6).fill(ratios(20)),
      "Technology", "2026-11-30T21:00:00Z");
    const blended = blendStockPulse(technical, fundamentals);
    expect(blended.score).toBe(72.5);
    expect(blended.state).toBe("Constructive");
    expect(blended.direction).toBe("rising");
    expect(blended.scoring).toMatchObject({
      basis: "blended", technicalScore: 80, technicalWeight: 0.75, fundamentalWeight: 0.25,
    });
    expect(blended.components).toBe(technical.components);
    expect(technical.score).toBe(80);
  });

  it("retains a real technical score with an explicit warning when fundamentals are missing", () => {
    const technical = { ...calculateStockPulse([], { symbol: "TEST" }), score: 0 };
    const blended = blendStockPulse(technical, unavailableFundamentals("Provider unavailable"));
    expect(blended.score).toBe(0);
    expect(blended.scoring).toMatchObject({ basis: "technical-only", fundamentalWeight: 0, technicalWeight: 1 });
    expect(blended.warnings.some((warning) => warning.includes("technical-only"))).toBe(true);
  });

  it("cannot manufacture a Pulse from fundamentals when technical history is uncalculable", () => {
    const technical = calculateStockPulse([], { symbol: "TEST" });
    const fundamentals = scoreFundamentalValuation(ratios(10), Array(6).fill(ratios(20)),
      "Technology", "2026-11-30T21:00:00Z");
    expect(blendStockPulse(technical, fundamentals).score).toBeNull();
  });
});
