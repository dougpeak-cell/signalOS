import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";
import { loadAnalystRevisions } from "@/lib/experts/analystHistory";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Daily analyst collection", () => {
  it("rejects unauthenticated requests before contacting any provider", async () => {
    vi.stubEnv("CRON_SECRET", "test-only");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect((await GET(new Request("https://example.test/api/cron/analyst-daily"))).status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("skips today's existing rows, collects the remaining research symbol and reads comparable history", async () => {
    vi.stubEnv("CRON_SECRET", "test-only");
    vi.stubEnv("ANALYST_DAILY_SYMBOLS", "MSFT");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-only");
    vi.stubEnv("FMP_API_KEY", "test-only");
    const feeds: string[] = [];
    const writes: unknown[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, options?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : input);
      if (url.pathname.endsWith("/analyst_research_interest")) return Response.json([{ symbol: "AAPL" }]);
      if (url.pathname.endsWith("/analyst_daily_snapshots")) {
        if (options?.method === "POST") {
          writes.push(JSON.parse(String(options.body)));
          return Response.json([{ symbol: "AAPL" }], { status: 201 });
        }
        if (url.searchParams.get("symbol") === "eq.AAPL") {
          expect(url.searchParams.getAll("observed_on")).toEqual(["gte.2026-11-01", "lt.2026-12-01"]);
          return Response.json([{ observed_on: "2026-11-05", target_consensus: 100, fiscal_end: "2027-09-30", eps: 2 }]);
        }
        return Response.json([{ symbol: "MSFT" }]);
      }
      expect(url.searchParams.get("symbol")).toBe("AAPL");
      const path = url.pathname.split("/").at(-1)!;
      feeds.push(path);
      switch (path) {
        case "grades-consensus": return Response.json([{ symbol: "AAPL", consensus: "Buy", strongBuy: 1, buy: 3, hold: 1, sell: 0, strongSell: 0 }]);
        case "price-target-consensus": return Response.json([{ symbol: "AAPL", targetConsensus: 115 }]);
        case "analyst-estimates": return Response.json([{ symbol: "AAPL", date: "2099-09-30", epsAvg: 3, revenueAvg: 1000 }]);
        case "splits": return Response.json([{ symbol: "AAPL", date: "2026-11-20" }]);
        default: throw new Error("Unexpected data request");
      }
    });
    const response = await GET(new Request("https://example.test/api/cron/analyst-daily", {
      headers: { authorization: "Bearer test-only" },
    }));
    expect(await response.json()).toEqual({ ok: true, selected: 2, existing: 1, saved: 1, partial: 0, failed: [] });
    expect(feeds.sort()).toEqual(["analyst-estimates", "grades-consensus", "price-target-consensus"]);
    expect(writes).toEqual([expect.objectContaining({ symbol: "AAPL", buy_count: 4, target_consensus: 115, eps: 3, revenue: 1000 })]);
    const revisions = await loadAnalystRevisions({
      symbol: "AAPL", rating: { consensus: "Buy", buy: 4, hold: 1, sell: 0, targetConsensus: 115, targetHigh: null, targetLow: null },
      estimate: { date: "2027-09-30", eps: 3, revenue: 1000 },
    }, new Date("2026-12-01T12:00:00Z"));
    expect(revisions).toMatchObject({ target: null, eps: null, splitWarning: expect.stringContaining("2026-11-20") });
  });
});
