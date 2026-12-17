import { expect, it } from "vitest";
import { latestCall, summarizeEarnings } from "@/lib/experts/earnings";

it("flags a fresh release separately from the previous statement even when filed after its announcement", () => {
  const today = "2026-12-17";
  const events = [
    { symbol: "XYZ", date: today, revenueActual: 120, epsActual: 0 },
    { symbol: "XYZ", date: "2026-09-30", revenueActual: 100 },
  ];
  const previous = { symbol: "XYZ", date: "2026-09-03", filingDate: "2026-10-09", period: "Q4",
    fiscalYear: 2026, reportedCurrency: "USD", revenue: 100 };
  const current = { ...previous, date: "2026-12-03", filingDate: today, period: "Q1", fiscalYear: 2027, revenue: 120 };
  const result = summarizeEarnings("XYZ", today, events, [previous, { ...current, filingDate: "2026-12-20" }]);
  expect(result).toMatchObject({ justReported: true, partial: false, inferredUsd: true, quarter: { earlier: true, matched: false } });
  expect(summarizeEarnings("XYZ", "2026-12-18", events, [previous, current])).toMatchObject({
    justReported: false, quarter: { earlier: false, matched: true },
  });
  expect(summarizeEarnings("XYZ", today, events.slice(1), [previous, { ...current, reportedCurrency: "EUR" }]))
    .toMatchObject({ partial: true, inferredUsd: false });
  expect(summarizeEarnings("XYZ", today, events, [{ ...previous, revenue: 90 }]).inferredUsd).toBe(false);
});

it("selects the latest published call by day, preserving the provider's fiscal year", () => {
  expect(latestCall([
    { date: "2026-12-17 16:30:00", fiscalYear: 2027, quarter: 1 },
    { date: "2027-03-11", fiscalYear: 2027, quarter: 2 },
    { date: "2026-09-30", fiscalYear: 2026, quarter: 4 },
  ], "2026-12-17")).toEqual({ date: "2026-12-17", year: "2027", quarter: "1" });
});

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
