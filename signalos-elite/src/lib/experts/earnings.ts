import { fetchFmpRows, FmpDataError, type FmpRow } from "@/lib/experts/fmpClient";
import { isDate } from "@/lib/experts/hedgeFundInvestments";
import { earningsMarketDay } from "@/lib/market/upcomingEarnings";

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function compare(value: unknown, forecast: unknown) {
  const actual = numberOrNull(value);
  const estimate = numberOrNull(forecast);
  const difference = actual == null || estimate == null ? null : actual - estimate;
  return {
    actual, estimate, difference,
    percent: difference != null && estimate != null && estimate > 0 ? difference / estimate * 100 : null,
    result: difference == null ? null : difference > 0 ? "Beat" : difference < 0 ? "Miss" : "Met",
  };
}

function report(row: FmpRow, date: string) {
  const currency = row.currency ?? row.reportedCurrency;
  return {
    date, currency: typeof currency === "string" && /^[A-Z]{3}$/.test(currency) ? currency : null,
    eps: compare(row.epsActual, row.epsEstimated), revenue: compare(row.revenueActual, row.revenueEstimated),
  };
}

export type EarningsReport = ReturnType<typeof report>;

function trackRecord(history: EarningsReport[], key: "eps" | "revenue") {
  const comparable = history.filter(item => item[key].result);
  const beats = comparable.filter(item => item[key].result === "Beat").length;
  return { beats, total: comparable.length, rate: comparable.length ? beats / comparable.length * 100 : null };
}

function margin(row?: FmpRow) {
  const profit = numberOrNull(row?.grossProfit);
  const sales = numberOrNull(row?.revenue);
  return profit != null && sales != null && sales > 0 ? 100 * profit / sales : null;
}

function quarterlyRows(rows: FmpRow[], symbol: string, today: string, history: EarningsReport[]) {
  return rows.filter(row => row.symbol === symbol && isDate(row.date) && row.date <= today &&
    (row.filingDate == null || (isDate(row.filingDate) && row.filingDate <= today)) &&
    /^Q[1-4]$/.test(String(row.period)) && /^\d{4}$/.test(String(row.fiscalYear)))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .map(row => ({
      row,
      reportIndex: history.findIndex((item, index) => item.date >= String(row.date) &&
        (!history[index + 1] || history[index + 1].date < String(row.date)) &&
        item.revenue.actual != null && item.revenue.actual > 0 && item.revenue.actual === row.revenue),
    }));
}

function fundamentals(quarters: ReturnType<typeof quarterlyRows>, history: EarningsReport[]) {
  if (!quarters.length) return null;
  const { row: latest, reportIndex } = quarters[0];
  const prior = quarters.find(({ row }) => row.period === latest.period && Number(row.fiscalYear) === Number(latest.fiscalYear) - 1 &&
    typeof latest.reportedCurrency === "string" && /^[A-Z]{3}$/.test(latest.reportedCurrency) &&
    row.reportedCurrency === latest.reportedCurrency)?.row;
  const currentMargin = margin(latest);
  const previousMargin = margin(prior);
  return {
    period: `${latest.period} FY${latest.fiscalYear}`, end: String(latest.date),
    earlier: reportIndex > 0 || Boolean(history[1] && String(latest.date) <= history[1].date),
    matched: reportIndex === 0,
    growth: compare(latest.revenue, prior?.revenue).percent,
    margin: currentMargin,
    marginChange: currentMargin != null && previousMargin != null ? currentMargin - previousMargin : null,
  };
}

export function summarizeEarnings(symbol: string, today: string, events: FmpRow[], statements: FmpRow[]) {
  const dates = new Map<string, EarningsReport>();
  for (const row of events) {
    if (row.symbol !== symbol || !isDate(row.date)) continue;
    const item = report(row, row.date);
    if ((row.epsActual != null && item.eps.actual == null) ||
      (row.revenueActual != null && item.revenue.actual == null)) continue;
    const previous = dates.get(row.date);
    if (previous) {
      for (const key of ["eps", "revenue"] as const) {
        if (item[key].actual == null && previous[key].actual != null) item[key] = previous[key];
      }
    }
    dates.set(item.date, item);
  }
  const sorted = [...dates.values()].sort((a, b) => b.date.localeCompare(a.date));
  const reported = (item: EarningsReport) => item.eps.actual != null || item.revenue.actual != null;
  const history = sorted.filter(item => item.date <= today && reported(item)).slice(0, 8);
  const recent = trackRecord(history.slice(0, 4), "eps");
  const earlier = trackRecord(history.slice(4), "eps");
  const latest = history[0];
  const next = sorted.filter(item => item.date >= today && !reported(item)).at(-1);
  // FMP's calendar often omits currency. Only infer USD from corroborating statement revenue.
  const quarters = quarterlyRows(statements, symbol, today, history);
  const inferredUsd = quarters.some(item => item.reportIndex >= 0) && quarters.every(({ row }) => row.reportedCurrency === "USD") &&
    !sorted.some(row => row.currency && row.currency !== "USD");
  return {
    history, next, inferredUsd,
    justReported: latest?.date === today,
    partial: Boolean(latest && (latest.eps.actual == null || latest.revenue.actual == null)),
    momentum: recent.total === 4 && earlier.total === 4 ? { recent: recent.beats, earlier: earlier.beats } : null,
    eps: trackRecord(history, "eps"), revenue: trackRecord(history, "revenue"),
    quarter: fundamentals(quarters, history),
  };
}

export function callDate(value: unknown): string | null {
  const date = typeof value === "string" ? value.split(/[T ]/)[0] : null;
  return isDate(date) ? date : null;
}

export function latestCall(rows: FmpRow[], today: string): { date: string; year: string; quarter: string } | null {
  const calls = rows.flatMap(row => {
    const date = callDate(row.date);
    const year = String(row.fiscalYear);
    const quarter = String(row.quarter);
    return date && date <= today && /^\d{4}$/.test(year) && /^[1-4]$/.test(quarter)
      ? [{ date, year, quarter }] : [];
  });
  return calls.sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;
}

export async function loadLatestCall(symbol: string): Promise<ReturnType<typeof latestCall>> {
  const calls = await fetchFmpRows("earning-call-transcript-dates", { symbol }, 3600);
  return latestCall(calls, earningsMarketDay(new Date()));
}

async function feed(path: string, params: Record<string, string>): Promise<FmpRow[]> {
  try {
    return await fetchFmpRows(path, params, 900);
  } catch (error) {
    if (!(error instanceof FmpDataError)) throw error;
    console.warn(`Earnings Intelligence: ${path} unavailable.`, error.message);
    return [];
  }
}

export async function loadEarnings(symbol: string): Promise<ReturnType<typeof summarizeEarnings>> {
  const [events, statements] = await Promise.all([
    feed("earnings", { symbol, limit: "16" }),
    feed("income-statement", { symbol, period: "quarter", limit: "9" }),
  ]);
  return summarizeEarnings(symbol, earningsMarketDay(new Date()), events, statements);
}
