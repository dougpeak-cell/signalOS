import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildSectorPulseReadings, getSectorPulseCandidates, type SectorPulseReadings } from "@/lib/vision/sector-pulse";

vi.mock("@/lib/amsa/get-current-stock-pulse", () => ({ resolveCurrentStockPulse: vi.fn() }));
const latest = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseAdminClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: latest }) }) }) }),
}));
vi.mock("@/lib/vision/sector-pulse", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/vision/sector-pulse")>(),
  buildSectorPulseReadings: vi.fn(),
}));

beforeEach(() => {
  vi.stubEnv("VISION_LISTED_PULSE_ENABLED", "false");
  vi.resetModules();
  vi.clearAllMocks();
});
afterEach(() => vi.unstubAllEnvs());

function request(sector: string): NextRequest {
  return new NextRequest(`http://localhost/api/vision/sector-pulse?sector=${encodeURIComponent(sector)}`);
}

describe("sector Pulse endpoint", () => {
  it("serves published rankings without scoring on demand or hiding missing publications", async () => {
    vi.stubEnv("VISION_LISTED_PULSE_ENABLED", "true");
    const { GET } = await import("./route");
    const payload = { sector: "Materials", readings: [], listedSession: { date: "2026-12-01", mode: "intraday" } };
    latest.mockResolvedValueOnce({ data: { payload }, error: null }).mockResolvedValueOnce({ data: null, error: null });
    expect(await (await GET(request("Materials"))).json()).toEqual(payload);
    expect((await GET(request("Materials"))).status).toBe(503);
    expect(buildSectorPulseReadings).not.toHaveBeenCalled();
  });
  it("rejects unsupported sectors without fetching the universe", async () => {
    const { GET } = await import("./route");
    const response = await GET(request("Not a sector"));
    expect(response.status).toBe(400);
    expect(buildSectorPulseReadings).not.toHaveBeenCalled();
  });

  it("shares in-flight calculations and returns the ranked data with no browser caching", async () => {
    const { GET } = await import("./route");
    const payload: SectorPulseReadings = {
      sector: "Technology", generatedAt: "2026-06-01T22:00:00Z",
      candidateCount: 1, availableCount: 1, unavailableCount: 0,
      readings: [{
        symbol: "ABC", company: "Example", score: 85, state: "Strong", confidence: 90,
        close: 100, asOf: "2026-06-01T20:00:00Z", components: { trend: 95 },
      }],
    };
    vi.mocked(buildSectorPulseReadings).mockResolvedValue(payload);
    const responses = await Promise.all([GET(request("Technology")), GET(request("Technology"))]);

    expect(buildSectorPulseReadings).toHaveBeenCalledExactlyOnceWith(
      getSectorPulseCandidates("Technology"), "Technology", expect.any(Function),
    );
    expect(responses[0].status).toBe(200);
    expect(responses[0].headers.get("Cache-Control")).toBe("no-store");
    expect(await responses[0].json()).toEqual(payload);
    expect(await responses[1].json()).toEqual(payload);
  });

  it("surfaces upstream errors and evicts failed calculations so a retry can succeed", async () => {
    const { GET } = await import("./route");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(buildSectorPulseReadings)
      .mockRejectedValueOnce(new Error("Provider unavailable"))
      .mockResolvedValueOnce({
      sector: "Energy", generatedAt: "2026-06-01T22:00:00Z",
      candidateCount: 0, availableCount: 0, unavailableCount: 0, readings: [],
    });

    const failed = await GET(request("Energy"));
    expect(failed.status).toBe(502);
    expect(await failed.json()).toHaveProperty("error");
    expect((await GET(request("Energy"))).status).toBe(200);
    expect(buildSectorPulseReadings).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});
