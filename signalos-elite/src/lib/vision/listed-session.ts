import { marketNumber } from "@/lib/market/fmpData";
import type { FmpRow } from "@/lib/experts/fmpClient";
import type { HistoricalBar } from "@/lib/amsa/types";

const eastern = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York", weekday: "short", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function listedSession(now: Date): { date: string; mode: "intraday" | "close" } | null {
  const p = Object.fromEntries(eastern.formatToParts(now).map(({ type, value }) => [type, value]));
  const minutes = Number(p.hour) * 60 + Number(p.minute);
  if (p.weekday === "Sat" || p.weekday === "Sun" || minutes < 575) return null;
  return { date: `${p.year}-${p.month}-${p.day}`, mode: minutes < 960 ? "intraday" : "close" };
}

export function quoteSessionBar(quote: FmpRow | undefined, now: Date): { bar: HistoricalBar; asOf: string } {
  const timestamp = marketNumber(quote?.timestamp);
  const time = timestamp === null ? NaN : timestamp * 1000;
  const session = listedSession(now);
  const quoted = Number.isFinite(time) ? listedSession(new Date(time)) : null;
  const open = marketNumber(quote?.open), high = marketNumber(quote?.dayHigh), low = marketNumber(quote?.dayLow);
  const close = marketNumber(quote?.price), volume = marketNumber(quote?.volume);
  if (session?.mode !== "intraday" || quoted?.mode !== "intraday" || quoted.date !== session.date ||
    time > now.getTime() || now.getTime() - time > 20 * 60_000 || open === null || high === null ||
    low === null || close === null || volume === null || volume <= 0 || low <= 0 ||
    low > Math.min(open, close) || high < Math.max(open, close)) {
    throw new Error("No recent regular-session OHLCV quote.");
  }
  return { asOf: new Date(time).toISOString(), bar: { time: session.date, open, high, low, close, volume } };
}
