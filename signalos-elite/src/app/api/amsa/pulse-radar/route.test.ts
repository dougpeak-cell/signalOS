import { beforeEach, describe, expect, it, vi } from "vitest";
import { STOCK_PULSE_SCORING_VERSION } from "@/lib/fundamentals/valuationScore";

const query = vi.hoisted(() => ({
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  order: vi.fn().mockReturnThis(),
  limit: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseAdminClient: () => ({ from: () => query }),
}));

import { GET } from "./route";

function row(symbol: string, score: number, date: string, basis = "blended", status = "ready") {
  return {
    entity_key: symbol, score, snapshot_date: date, calculated_at: `${date}T21:00:00Z`, status,
    metadata: { verified: true, scoringVersion: STOCK_PULSE_SCORING_VERSION, scoringBasis: basis },
  };
}

beforeEach(() => vi.clearAllMocks());

describe("Pulse Radar scoring comparisons", () => {
  it("keeps current rankings but suppresses movement across scoring bases", async () => {
    query.limit.mockResolvedValue({ error: null, data: [
      row("AAPL", 80, "2026-11-30"),
      row("AAPL", 60, "2026-11-27", "technical-only"),
      row("MSFT", 70, "2026-11-30"),
      row("MSFT", 65, "2026-11-27"),
      row("CVX", 50, "2026-11-30", "technical-only", "partial"),
      row("CVX", 55, "2026-11-27", "technical-only", "partial"),
    ] });
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      success: true,
      highest: [{ symbol: "AAPL", value: 80 }, { symbol: "MSFT", value: 70 }, { symbol: "CVX", value: 50 }],
      improved: [{ symbol: "MSFT", value: 5 }],
      warnings: [{ symbol: "CVX", value: -5 }],
    });
    expect(query.eq).toHaveBeenCalledWith("metadata->>scoringVersion", STOCK_PULSE_SCORING_VERSION);
  });
});
