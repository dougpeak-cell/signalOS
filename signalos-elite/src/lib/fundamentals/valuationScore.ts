export const STOCK_PULSE_SCORING_VERSION = "amsa-fundamentals-v2";
export const STOCK_PULSE_FUNDAMENTAL_WEIGHT = 0.25;

export const VALUATION_METRICS = [
  { key: "pe", label: "P/E (TTM)", field: "priceToEarningsRatioTTM", weight: 30 },
  { key: "peg", label: "PEG (TTM)", field: "priceToEarningsGrowthRatioTTM", weight: 25 },
  { key: "evEbitda", label: "EV / EBITDA (TTM)", field: "enterpriseValueMultipleTTM", weight: 15 },
  { key: "priceSales", label: "Price / Sales (TTM)", field: "priceToSalesRatioTTM", weight: 10 },
  { key: "priceBook", label: "Price / Book (TTM)", field: "priceToBookRatioTTM", weight: 10 },
  { key: "priceCashFlow", label: "Price / Operating Cash Flow (TTM)", field: "priceToOperatingCashFlowRatioTTM", weight: 10 },
] as const;

export type ValuationMetricKey = (typeof VALUATION_METRICS)[number]["key"];
export type ValuationRatios = Record<ValuationMetricKey, number | null>;

export type ValuationMetricReading = {
  key: ValuationMetricKey;
  label: string;
  value: number | null;
  sectorMedian: number | null;
  differencePercent: number | null;
  peerCount: number;
  score: number | null;
  weight: number;
  status: "available" | "unavailable" | "not-meaningful" | "insufficient-peers";
};

export type FundamentalAssessment = {
  score: number | null;
  status: "complete" | "partial" | "unavailable";
  sector: string | null;
  metrics: ValuationMetricReading[];
  coveragePercent: number;
  retrievedAt: string;
  warning: string | null;
};

export type StockPulseScoring = {
  version: string;
  basis: "blended" | "technical-only";
  technicalScore: number | null;
  fundamentals: FundamentalAssessment;
  technicalWeight: number;
  fundamentalWeight: number;
};

export function stockScoringIdentity(snapshot: { metadata: unknown }): string {
  const metadata = snapshot.metadata;
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return "amsa-technical-v1:technical-only";
  const version = "scoringVersion" in metadata && typeof metadata.scoringVersion === "string"
    ? metadata.scoringVersion : "amsa-technical-v1";
  const basis = "scoringBasis" in metadata && typeof metadata.scoringBasis === "string"
    ? metadata.scoringBasis : "technical-only";
  return `${version}:${basis}`;
}

function median(values: number[]): number | null {
  if (values.length < 5) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function scoreFundamentalValuation(
  ratios: ValuationRatios,
  peers: ValuationRatios[],
  sector: string | null,
  retrievedAt: string,
  warning: string | null = null,
): FundamentalAssessment {
  const metrics = VALUATION_METRICS.map((metric): ValuationMetricReading => {
    const raw = ratios[metric.key];
    const value = typeof raw === "number" && Number.isFinite(raw) ? raw : null;
    const peerValues = peers.map((peer) => peer[metric.key])
      .filter((entry): entry is number => entry !== null && Number.isFinite(entry) && entry > 0);
    const sectorMedian = median(peerValues);
    const status = value === null ? "unavailable" : value <= 0 ? "not-meaningful"
      : sectorMedian === null ? "insufficient-peers" : "available";
    const relative = status === "available" ? value! / sectorMedian! : null;
    return {
      key: metric.key, label: metric.label, value, sectorMedian, peerCount: peerValues.length,
      differencePercent: relative === null ? null : (relative - 1) * 100,
      score: relative === null ? null : Math.max(0, Math.min(100, 50 - 50 * Math.log2(relative))),
      weight: metric.weight, status,
    };
  });
  const available = metrics.filter((metric) => metric.score !== null);
  const coveragePercent = available.reduce((sum, metric) => sum + metric.weight, 0);
  const score = available.length >= 2 && coveragePercent >= 35
    ? available.reduce((sum, metric) => sum + metric.score! * metric.weight, 0) / coveragePercent
    : null;
  return {
    score: score === null ? null : Math.round(score * 10) / 10,
    status: score === null ? "unavailable" : available.length === metrics.length ? "complete" : "partial",
    sector, metrics, coveragePercent, retrievedAt, warning,
  };
}

export function unavailableFundamentals(warning: string, retrievedAt = new Date().toISOString()): FundamentalAssessment {
  const ratios = Object.fromEntries(VALUATION_METRICS.map(({ key }) => [key, null])) as ValuationRatios;
  return scoreFundamentalValuation(ratios, [], null, retrievedAt, warning);
}
