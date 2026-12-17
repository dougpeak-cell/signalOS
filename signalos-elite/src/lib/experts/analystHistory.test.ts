import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { compareAnalystHistory, selectAnalystSymbols } from "@/lib/experts/analystHistory";

const current = {
  symbol: "AAPL",
  rating: { consensus: "Buy", buy: 10, hold: 2, sell: 0, targetConsensus: 110, targetLow: 95, targetHigh: 125 },
  estimate: { date: "2027-09-30", eps: -0.5, revenue: 800 },
};
const earlier = {
  observed_on: "2026-11-03", consensus: "Hold", target_consensus: 100,
  fiscal_end: "2026-09-30", eps: 2, revenue: 1200,
};
const later = {
  ...earlier, observed_on: "2026-11-25", fiscal_end: "2027-09-30", eps: -1, revenue: 1000, target_consensus: 115,
};

describe("Analyst revision history", () => {
  it("prioritizes configured tickers and fills the cap with distinct valid recent lookups", () => {
    const symbols = selectAnalystSymbols([" aapl ", "MSFT", "not a ticker"], [
      "AAPL", "BRK.B", ...Array.from({ length: 60 }, (_, i) => `S${i}`),
    ]);
    expect(symbols).toHaveLength(50);
    expect(symbols.slice(0, 4)).toEqual(["AAPL", "MSFT", "BRK.B", "S0"]);
    expect(symbols.at(-1)).toBe("S46");
  });

  it("uses a separate matching fiscal baseline and avoids misleading percentages on losses", () => {
    const result = compareAnalystHistory(current, [earlier, later], null, true);
    expect(result.target).toEqual({ since: earlier.observed_on, current: 110, previous: 100, percent: 10 });
    expect(result.eps).toEqual({ since: later.observed_on, current: -0.5, previous: -1, percent: null });
    expect(result.revenue?.percent).toBe(-20);
    expect(compareAnalystHistory(current, [earlier], null, true).eps).toBeNull();
  });

  it("blocks split-crossing and unverified per-share comparisons without losing revenue", () => {
    const result = compareAnalystHistory(current, [earlier, later], earlier.observed_on, true);
    expect(result.target?.previous).toBe(115);
    expect(result.consensus?.previous).toBe("Hold");
    const unverified = compareAnalystHistory(current, [later], null, false);
    expect(unverified).toMatchObject({ target: null, eps: null, revenue: { previous: 1000 } });
    expect(unverified.splitWarning).toBeTruthy();
  });

  it("keeps one immutable daily snapshot and rejects empty observations", async () => {
    const db = new PGlite();
    try {
      await db.exec("create role anon; create role authenticated; create role service_role bypassrls;");
      await db.exec(await readFile(resolve("supabase", "migrations", "20261217140000_analyst_daily_history.sql"), "utf8"));
      await db.exec("set role service_role");
      const insert = `insert into analyst_daily_snapshots(symbol, fiscal_end, eps)
        values ('AAPL', '2027-09-30', $1) on conflict(symbol, observed_on) do nothing returning symbol`;
      expect((await db.query(insert, [2])).rows).toHaveLength(1);
      expect((await db.query(insert, [8])).rows).toHaveLength(0);
      expect((await db.query("select eps::float8 from analyst_daily_snapshots")).rows).toEqual([{ eps: 2 }]);
      await expect(db.query("insert into analyst_daily_snapshots(symbol) values ('MSFT')")).rejects.toThrow();
      await expect(db.query("update analyst_daily_snapshots set eps = 0")).rejects.toThrow();
      await db.exec("reset role; set role authenticated");
      await expect(db.query("select symbol from analyst_research_interest")).rejects.toThrow();
      await expect(db.query("select symbol from analyst_daily_snapshots")).rejects.toThrow();
    } finally {
      await db.close();
    }
  }, 30_000);
});
