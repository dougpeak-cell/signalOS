import { describe, expect, it } from "vitest";
import { classifyListings, parseCommonListings } from "./listed-universe";
import { listedSession, quoteSessionBar } from "./listed-session";

describe("listed-stock eligibility", () => {
  const directory = [
    "Nasdaq Traded|Symbol|Security Name|Listing Exchange|ETF|Test Issue",
    "Y|AAA|Alpha Ordinary Shares|Q|N|N", "Y|B.B|Beta Class B Common Stock|N|N|N",
    "Y|SM|Small Common Shares|A|N|N", "Y|OT|OTC Common Stock|P|N|N",
    "Y|W|Warrants to buy Common Stock|Q|N|N", "Y|E|Example Common Stock|Q|Y|N",
    "Y|P|Depositary Shares representing Preferred Stock|Q|N|N", "Y|F|Income Fund Common Shares|N|N|N",
    "Y|TEST|Test Common Stock|Q|N|Y", "File Creation Time: 12012026|||||",
  ].join("\n");
  it("intersects primary exchanges and share classes with active classified non-fund equities", () => {
    const listings = parseCommonListings(directory);
    expect([...listings]).toEqual([["AAA", "NASDAQ"], ["B-B", "NYSE"], ["SM", "AMEX"]]);
    const row = { symbol: "B-B", sector: "Financial Services", isActivelyTrading: true, isFund: false, isEtf: false };
    expect(classifyListings(listings, [row, row, { ...row, symbol: "SM" }], "NYSE")).toEqual([
      { ticker: "B-B", name: null, sector: "Financials" },
    ]);
    expect(classifyListings(listings, [{ ...row, sector: null }, { ...row, isFund: true },
      { ...row, isEtf: true }, { ...row, isActivelyTrading: false }], "NYSE")).toEqual([]);
    expect(() => parseCommonListings(directory.split("File Creation Time:")[0])).toThrow("Incomplete");
  });
});

describe("listed-stock session prices", () => {
  const now = new Date("2026-07-14T16:30:00Z");
  const quote = { open: 100, price: 102, dayHigh: 103, dayLow: 98, volume: 1000, timestamp: now.getTime() / 1000 - 60 };
  it("uses a recent same-session quote and rejects stale or inconsistent OHLCV", () => {
    expect(quoteSessionBar(quote, now)).toEqual({ asOf: "2026-07-14T16:29:00.000Z",
      bar: { time: "2026-07-14", open: 100, close: 102, high: 103, low: 98, volume: 1000 } });
    expect(() => quoteSessionBar({ ...quote, timestamp: quote.timestamp - 1200 }, now)).toThrow();
    expect(() => quoteSessionBar({ ...quote, dayHigh: 99 }, now)).toThrow();
  });
  it("switches to daily closes in Eastern time and skips pre-open/weekends", () => {
    expect(listedSession(new Date("2026-07-14T20:01:00Z"))?.mode).toBe("close");
    expect(listedSession(new Date("2026-12-01T20:01:00Z"))?.mode).toBe("intraday");
    expect(listedSession(new Date("2026-12-01T14:15:00Z"))).toBeNull();
    expect(listedSession(new Date("2026-12-05T18:00:00Z"))).toBeNull();
  });
});
