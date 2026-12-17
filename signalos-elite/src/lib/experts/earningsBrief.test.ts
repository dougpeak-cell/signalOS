import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { requestEarningsBrief } from "@/app/actions/earningsBrief";
import { verifyPoints } from "@/lib/experts/earningsBrief";

const mocks = vi.hoisted(() => ({
  settings: vi.fn(), feed: vi.fn(), rpc: vi.fn(), generate: vi.fn(), update: vi.fn(),
}));
vi.mock("@/lib/sigi/settings", () => ({ getSigiSettingsViewForCurrentUser: mocks.settings }));
vi.mock("@/lib/experts/fmpClient", () => ({ fetchFmpRows: mocks.feed }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () => ({ auth: { getUser: async () => ({ data: { user: { id: "member" } } }) } }),
  createSupabaseAdminClient: () => ({ rpc: mocks.rpc, from: () => ({ update: mocks.update }) }),
}));
vi.mock("openai", () => ({ default: class { responses = { create: mocks.generate }; } }));
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

const evidence = "Renewals continued to increase.";
const point = { topic: "Growth drivers", text: "Management reported rising renewals.", evidence, line: 1 };

it("rejects unverifiable speaker citations", () => {
  expect(() => verifyPoints({ points: [point] }, ["CEO: Different statement."])).toThrow();
  expect(() => verifyPoints({ points: [point] }, [`Operator: ${evidence}`])).toThrow();
});

it("requires Pro, explicit approval and a funded allowance before requesting metadata", async () => {
  vi.stubEnv("OPENAI_API_KEY", "test").stubEnv("EARNINGS_MONTHLY_BUDGET_CENTS", "10")
    .stubEnv("EARNINGS_TRANSCRIPT_USE_APPROVED", "true");
  mocks.settings.mockResolvedValueOnce({ isSignedIn: true, hasProFeatures: false })
    .mockResolvedValue({ isSignedIn: true, hasProFeatures: true });
  expect(await requestEarningsBrief("XYZ")).toHaveProperty("error");
  vi.stubEnv("EARNINGS_TRANSCRIPT_USE_APPROVED", "false");
  expect(await requestEarningsBrief("XYZ")).toHaveProperty("error");
  vi.stubEnv("EARNINGS_TRANSCRIPT_USE_APPROVED", "true").stubEnv("EARNINGS_MONTHLY_BUDGET_CENTS", "9");
  expect(await requestEarningsBrief("XYZ")).toHaveProperty("error");
  expect(mocks.feed).not.toHaveBeenCalled();
});

it("generates only after reservation, saves no transcript and skips downloads on hits and denials", async () => {
  vi.stubEnv("OPENAI_API_KEY", "test").stubEnv("EARNINGS_MONTHLY_BUDGET_CENTS", "29")
    .stubEnv("EARNINGS_TRANSCRIPT_USE_APPROVED", "true");
  mocks.settings.mockResolvedValue({ hasProFeatures: true, isSignedIn: true });
  const date = "2024-10-28";
  mocks.feed.mockImplementation(async path => path === "earning-call-transcript-dates"
    ? [{ quarter: 1, fiscalYear: 2025, date }]
    : [{ symbol: "XYZ", period: "Q1", year: 2025, date, content: `CEO: ${evidence}` }]);
  mocks.rpc.mockResolvedValueOnce({ data: { status: "reserved", id: "reservation" } });
  mocks.generate.mockResolvedValue({ status: "completed", output_text: JSON.stringify({ points: [point] }) });
  mocks.update.mockReturnValue({ eq: () => ({ select: () => ({ single: async () => ({ data: { id: "reservation" } }) }) }) });
  const first = await requestEarningsBrief("xyz");
  expect(mocks.rpc).toHaveBeenCalledWith("reserve_earnings_brief", {
    p_key: "XYZ:2025:1:2024-10-28", p_user: "member", p_limit: 2,
  });
  expect(first).toMatchObject({ cached: false, points: [{ speaker: "CEO", text: point.text }] });
  expect(JSON.stringify(mocks.update.mock.calls)).not.toContain(evidence);
  mocks.rpc.mockResolvedValueOnce({ data: { status: "cached", summary: mocks.update.mock.calls[0][0].summary } });
  expect(await requestEarningsBrief("XYZ")).toEqual({ ...first, cached: true });
  for (const status of ["budget", "limited", "pending"]) {
    mocks.rpc.mockResolvedValueOnce({ data: { status } });
    expect(await requestEarningsBrief("XYZ")).toHaveProperty("error");
  }
  expect(mocks.generate).toHaveBeenCalledTimes(1);
  expect(mocks.feed.mock.calls.filter(([path]) => path === "earning-call-transcript")).toHaveLength(1);
});

it("shares completed calls across users while enforcing duplicate, hourly and monthly limits in Postgres", async () => {
  const db = new PGlite();
  try {
    await db.exec("create role anon; create role authenticated; create role service_role bypassrls;");
    await db.exec(await readFile(resolve("supabase", "migrations", "20261217160000_earnings_briefs.sql"), "utf8"));
    const reserve = async (key: string, user = 1, limit = 10) => (await db.query<{ result: { status: string } }>(
      "select reserve_earnings_brief($1,$2,$3) as result", [key, `00000000-0000-0000-0000-00000000000${user}`, limit],
    )).rows[0].result.status;
    await db.exec("set role authenticated");
    await expect(reserve("A")).rejects.toThrow(/permission/);
    await expect(db.query("select summary from earnings_briefs")).rejects.toThrow(/permission/);
    await db.exec("reset role; set role service_role");
    expect(await Promise.all([reserve("A"), reserve("A", 2)])).toEqual(["reserved", "pending"]);
    expect(await reserve("B", 2, 1)).toBe("budget");
    await db.exec(`update earnings_briefs set summary = '[{"topic":"Risks"}]' where call_key='A'`);
    expect(await reserve("A", 2, 1)).toBe("cached");
    for (const key of ["B", "C", "D", "E"]) expect(await reserve(key)).toBe("reserved");
    expect(await reserve("F")).toBe("limited");
    expect(await reserve("F", 2)).toBe("reserved");
  } finally {
    await db.close();
  }
}, 20000);
