import type { FundamentalAssessment } from "@/lib/fundamentals/valuationScore";
import { STOCK_PULSE_FUNDAMENTAL_WEIGHT, STOCK_PULSE_SCORING_VERSION } from "@/lib/fundamentals/valuationScore";
import { loadStockFundamentals } from "@/lib/fundamentals/loadStockFundamentals";
import { calculateStockPulse } from "./engine";
import { round, scoreToDirection, scoreToState } from "./math";
import type { AMSAEngineOptions, AMSAStockPulse, HistoricalBar } from "./types";

export function blendStockPulse(
  technical: AMSAStockPulse,
  fundamentals: FundamentalAssessment,
): AMSAStockPulse {
  const canBlend = technical.score !== null && fundamentals.score !== null;
  const fundamentalWeight = canBlend ? STOCK_PULSE_FUNDAMENTAL_WEIGHT : 0;
  const score = technical.score === null ? null : round(
    technical.score * (1 - fundamentalWeight) + (fundamentals.score ?? 0) * fundamentalWeight,
  );
  const warning = fundamentals.score === null
    ? "Fundamentals unavailable: Pulse is technical-only, not the 75/25 blend."
    : fundamentals.status === "partial" ? "Fundamentals use partial valuation coverage; missing ratios are excluded." : null;
  return {
    ...technical, score, state: scoreToState(score), direction: scoreToDirection(score),
    status: technical.status === "ready" && fundamentals.status !== "complete" ? "partial" : technical.status,
    warnings: [...technical.warnings, ...(warning ? [warning] : [])],
    scoring: {
      version: STOCK_PULSE_SCORING_VERSION,
      basis: canBlend ? "blended" : "technical-only",
      technicalScore: technical.score, fundamentals,
      technicalWeight: 1 - fundamentalWeight, fundamentalWeight,
    },
  };
}

export async function calculateEnrichedStockPulse(
  bars: HistoricalBar[],
  options: AMSAEngineOptions & { symbol: string },
  fundamentals?: FundamentalAssessment,
): Promise<AMSAStockPulse> {
  return blendStockPulse(
    calculateStockPulse(bars, options),
    fundamentals ?? await loadStockFundamentals(options.symbol),
  );
}
