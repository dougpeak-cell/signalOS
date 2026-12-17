import { expect, it } from "vitest";
import { summarizeEarnings } from "@/lib/experts/earnings";

it("distinguishes partial, zero and negative results from forecasts, excluding duplicates and future actuals", () => {
  const row = { symbol: "XYZ", date: "2026-12-17", epsEstimated: -0.1 };
  const result = summarizeEarnings("XYZ", row.date, [
    { ...row, epsActual: 0 }, { ...row, revenueActual: 90, revenueEstimated: 100 },
    { ...row, date: "2026-09-15", epsActual: -1, epsEstimated: 0 },
    { ...row, date: "2027-03-01" }, { ...row, date: "2027-02-29" },
    { ...row, date: "2027-02-01", revenueActual: 0 }, { ...row, date: "2027-05-01" },
    { ...row, symbol: "ABC", date: "2026-12-18" },
  ], []);
  expect(result.next?.date).toBe("2027-03-01");
  expect(result.history).toHaveLength(2);
  expect(result.history[0].eps).toMatchObject({ result: "Beat", difference: 0.1, percent: null });
  expect(result.history[1].eps).toMatchObject({ result: "Miss", percent: null });
  expect(result.eps).toEqual({ beats: 1, total: 2, rate: 50 });
  expect(result.revenue).toEqual({ beats: 0, total: 1, rate: 0 });
  expect(result.momentum).toBeNull();
});

it("compares the latest eight paired surprises and same-currency fiscal quarters independently", () => {
  const events = Array.from({ length: 9 }, (_, index) => ({
    symbol: "XYZ", date: `${2018 + index}-10-21`, epsEstimated: 1, epsActual: index > 4 ? 2 : 1,
  }));
  const quarter = { symbol: "XYZ", period: "Q1", date: "2026-09-30", fiscalYear: "2027",
    revenue: 120, grossProfit: 60, reportedCurrency: "EUR" };
  const prior = { ...quarter, date: "2025-09-30", fiscalYear: "2026", revenue: 100, grossProfit: 40 };
  const result = summarizeEarnings("XYZ", "2026-12-17", events, [prior, quarter]);
  expect(result.history).toHaveLength(8);
  expect(result.momentum).toEqual({ earlier: 0, recent: 4 });
  expect(result.quarter).toMatchObject({ period: "Q1 FY2027", growth: 20, margin: 50, marginChange: 10 });
  expect(summarizeEarnings("XYZ", "2026-12-17", [], [quarter, { ...prior, reportedCurrency: "USD" }]).quarter)
    .toMatchObject({ growth: null, marginChange: null });
});
