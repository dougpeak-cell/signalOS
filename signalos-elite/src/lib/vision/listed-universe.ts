import { fetchFmpRows, type FmpRow } from "@/lib/experts/fmpClient";
import { normalizeSector } from "@/lib/market/resolve-sector";
import type { SetupDiscoveryCandidate } from "@/lib/today/setupDiscovery";

const LISTINGS_URL = "https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqtraded.txt";
const exchangeCodes = new Map([["Q", "NASDAQ"], ["N", "NYSE"], ["A", "AMEX"]]);
const exchanges = ["NASDAQ", "NYSE", "AMEX"] as const;
const limit = 10000;

function listingKey(symbol: string): string {
  return symbol.trim().toUpperCase().replaceAll(".", "-");
}

export function parseCommonListings(text: string): Map<string, string> {
  const [header, ...lines] = text.trim().split(/\r?\n/);
  const columns = header.split("|");
  const required = ["Symbol", "Security Name", "Listing Exchange", "ETF", "Test Issue", "Nasdaq Traded"];
  if (!required.every((field) => columns.includes(field)) || !lines.at(-1)?.startsWith("File Creation Time:")) {
    throw new Error("Incomplete Nasdaq Trader symbol directory.");
  }
  const listings = new Map<string, string>();
  for (const line of lines.slice(0, -1)) {
    const fields = line.split("|");
    const field = (key: string) => fields[columns.indexOf(key)] ?? "";
    const exchange = exchangeCodes.get(field("Listing Exchange"));
    const name = field("Security Name");
    if (!exchange || field("Nasdaq Traded") !== "Y" || field("Test Issue") !== "N" || field("ETF") !== "N") continue;
    if (!/\b(common (stock|shares?)|ordinary shares?|shares? of beneficial interest|capital stock)\b/i.test(name) ||
      /\b(preferred|preference|depositary|depository|warrants?|rights?|units?|notes?|debentures?|fund|ETF|ETN)\b/i.test(name)) continue;
    listings.set(listingKey(field("Symbol")), exchange);
  }
  if (!listings.size) throw new Error("No eligible common shares in the exchange directory.");
  return listings;
}

export function classifyListings(listings: Map<string, string>, rows: FmpRow[], exchange: string): SetupDiscoveryCandidate[] {
  const stocks = new Map<string, SetupDiscoveryCandidate>();
  for (const row of rows) {
    if (typeof row.symbol !== "string" || listings.get(listingKey(row.symbol)) !== exchange ||
      row.isEtf !== false || row.isFund !== false || row.isActivelyTrading !== true) continue;
    const sector = normalizeSector(typeof row.sector === "string" ? row.sector : null);
    if (sector === "Unclassified") continue;
    stocks.set(listingKey(row.symbol), {
      ticker: row.symbol.trim().toUpperCase(), name: typeof row.companyName === "string" ? row.companyName : null, sector,
    });
  }
  return [...stocks.values()];
}

export async function loadListedUniverse(): Promise<SetupDiscoveryCandidate[]> {
  const response = await fetch(LISTINGS_URL, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Exchange directory failed (HTTP ${response.status}).`);
  const listings = parseCommonListings(await response.text());
  const stocks: SetupDiscoveryCandidate[] = [];
  for (const exchange of exchanges) {
    const rows = await fetchFmpRows("company-screener", {
      exchange, isActivelyTrading: "true", isEtf: "false", isFund: "false", limit: String(limit),
    }, 0);
    if (rows.length >= limit) throw new Error(`Truncated ${exchange} screener response.`);
    const eligible = classifyListings(listings, rows, exchange);
    if (!eligible.length) throw new Error(`No confirmed ${exchange} common stocks with a supported sector.`);
    stocks.push(...eligible);
  }
  console.info(`Classified ${stocks.length} of ${listings.size} exchange-directory common stock listings.`);
  return stocks;
}
