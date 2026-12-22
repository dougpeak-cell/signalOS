import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "./route";

const account = vi.hoisted(() => ({ context: vi.fn(), settings: vi.fn() }));
vi.mock("@/lib/intelligence/contextStore", () => ({ getStoredMarketContext: account.context }));
vi.mock("@/lib/sigi/settings", () => ({ getSigiSettingsViewForCurrentUser: account.settings }));

const publishedDate = "2026-12-22T14:00:00Z";
const grade = {
  symbol: "MU", newsTitle: "Micron earnings reaction", publishedDate, newsPublisher: "Test publisher",
  newsURL: "https://example.org/mu", gradingCompany: "Test Research", action: "upgrade",
  previousGrade: "Neutral", newGrade: "Outperform",
};
const article = {
  title: "MSFT company update", publisher: "Markets", publishedDate, symbol: "XYZ", url: "https://example.org/xyz",
};

function provider() {
  const fetcher = vi.fn(async (input: URL) => {
    const route = input.pathname.split("/").at(-1);
    switch (route) {
      case "grades-latest-news":
        return Response.json([grade, grade, { ...grade, newsURL: "https://another.org/duplicate" }]);
      case "price-target-latest-news":
        return Response.json([{ ...grade, gradingCompany: null, analystCompany: "Test Research", priceTarget: 175, newGrade: null }]);
      case "stock":
        return Response.json([{ ...article, title: "New forecast", symbol: "MSFT", url: "https://example.org/msft" }]);
      case "stock-latest":
        return Response.json([article, { ...article, title: "Future", publishedDate: "2026-12-22T17:00:00Z" },
          { ...article, title: "Old", publishedDate: "2026-12-19T14:59:59Z" },
          { ...article, title: "Invalid", url: "javascript:void(0)" }]);
      default: throw new Error("Unexpected feed");
    }
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-22T15:00:00Z"));
  vi.stubEnv("FMP_API_KEY", "test");
  account.context.mockResolvedValue({
    userId: "member", portfolio: [{ symbol: "mu", shares: 12345 }], watchlist: ["MU", { ticker: "msft" }, "BAD!"],
  });
  account.settings.mockResolvedValue({ hasProFeatures: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

it("combines source-linked rating and target events, prioritizes held symbols and does not infer holdings from text", async () => {
  const fetcher = provider();
  const response = await GET();
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  const feed = await response.json();
  expect(feed.stories).toHaveLength(3);
  expect(feed.stories).toEqual(expect.arrayContaining([
    expect.objectContaining({ symbol: "MU", personal: "Portfolio", earnings: true, analyst: true, details: [
      expect.objectContaining({ action: "Upgrade", previous: "Neutral", rating: "Outperform" }),
      expect.objectContaining({ action: "Price target", target: 175 }),
    ] }),
    expect.objectContaining({ symbol: "MSFT", personal: "Watchlist" }),
    expect.objectContaining({ symbol: "XYZ", personal: null }),
  ]));
  expect(fetcher.mock.calls.flatMap(([url]) => url.searchParams.getAll("symbols"))).toEqual(["MSFT,MU"]);
  expect(JSON.stringify(feed)).not.toContain("12345");
});

it("returns the source headline but no Pro fields to other members", async () => {
  account.settings.mockResolvedValue({ hasProFeatures: false });
  provider();
  const body = await (await GET()).text();
  expect(body).toContain(grade.newsTitle);
  expect(body).toContain("Portfolio");
  expect(body).not.toMatch(/Test Research|Outperform|Neutral|priceTarget|\"target\":/);
});

it("never uses an anonymous stored context as a personal list and preserves other feeds on failure", async () => {
  account.context.mockResolvedValue({ userId: null, portfolio: [{ symbol: "MU" }], watchlist: ["MSFT"] });
  const fetcher = provider();
  fetcher.mockResolvedValueOnce(new Response(null, { status: 503 }));
  const feed = await (await GET()).json();
  expect(feed.hasStocks).toBe(false);
  expect(feed.unavailable).toEqual(["Market news"]);
  expect(feed.stories[0]).toMatchObject({ personal: null, symbol: "MU" });
  expect(fetcher).toHaveBeenCalledTimes(3);
});
