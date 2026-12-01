import type { ResolvedCurrentStockPulse } from "@/lib/amsa/get-current-stock-pulse";
import type { AMSAComponentName, AMSAState } from "@/lib/amsa/types";
import { resolveSector, type NormalizedSector } from "@/lib/market/resolve-sector";
import { COMPANY_NAMES, SECTOR_STOCKS } from "@/lib/screenerSectorUniverse";
import type { SetupDiscoveryCandidate } from "@/lib/today/setupDiscovery";
import type { StockPulseScoring } from "@/lib/fundamentals/valuationScore";

export const PULSE_SECTORS = [
  "Technology", "Communication Services", "Consumer Discretionary",
  "Consumer Staples", "Energy", "Financials", "Healthcare", "Industrials",
  "Materials", "Real Estate", "Utilities",
] as const satisfies readonly NormalizedSector[];

export type PulseSector = (typeof PULSE_SECTORS)[number];
export const MAX_SECTOR_READINGS = 30;

// Extend Vision's rankings without changing the peer medians used to score stocks.
const EXTRA_SECTOR_STOCKS: Record<PulseSector, Record<string, string>> = {
  Technology: Object.fromEntries(
    ["MU", "LRCX", "KLAC", "AMAT", "TXN", "ADI", "MRVL", "NXPI", "MCHP", "INTC", "SNPS", "CDNS"]
      .map((ticker) => [ticker, COMPANY_NAMES[ticker]]),
  ),
  "Communication Services": {
    PINS: "Pinterest", RDDT: "Reddit", TTD: "The Trade Desk", OMC: "Omnicom", NWSA: "News Corp",
    NYT: "The New York Times", TKO: "TKO Group", AMC: "AMC Entertainment", IRDM: "Iridium Communications",
    SATS: "EchoStar", CNK: "Cinemark", NXST: "Nexstar Media", RCI: "Rogers Communications", BCE: "BCE",
  },
  "Consumer Discretionary": {
    HLT: "Hilton", YUM: "Yum! Brands", DPZ: "Domino's Pizza", DHI: "D.R. Horton", LEN: "Lennar",
    PHM: "PulteGroup", GM: "General Motors", F: "Ford Motor", EBAY: "eBay", DECK: "Deckers Outdoor",
    WSM: "Williams-Sonoma", NVR: "NVR", BBY: "Best Buy",
  },
  "Consumer Staples": {
    ADM: "Archer-Daniels-Midland", BG: "Bunge", BJ: "BJ's Wholesale Club", CPB: "The Campbell's Company",
    CAG: "Conagra Brands", HRL: "Hormel Foods", TSN: "Tyson Foods", STZ: "Constellation Brands",
    TAP: "Molson Coors", SYY: "Sysco", MKC: "McCormick", LW: "Lamb Weston",
  },
  Energy: {
    TRGP: "Targa Resources", LNG: "Cheniere Energy", EXE: "Expand Energy", CHRD: "Chord Energy",
    OVV: "Ovintiv", MTDR: "Matador Resources", PR: "Permian Resources", RRC: "Range Resources",
    AR: "Antero Resources", CNX: "CNX Resources", SU: "Suncor Energy", CNQ: "Canadian Natural Resources",
    FTI: "TechnipFMC", NOV: "NOV",
  },
  Financials: {
    V: "Visa", MA: "Mastercard", MCO: "Moody's", AJG: "Arthur J. Gallagher", TRV: "Travelers",
    AFL: "Aflac", MET: "MetLife", ALL: "Allstate", PNC: "PNC Financial Services", TFC: "Truist",
    FITB: "Fifth Third Bancorp", KEY: "KeyCorp",
  },
  Healthcare: {
    VRTX: "Vertex Pharmaceuticals", ZTS: "Zoetis", HCA: "HCA Healthcare", MCK: "McKesson",
    CNC: "Centene", EW: "Edwards Lifesciences", IDXX: "IDEXX Laboratories", DXCM: "Dexcom",
    IQV: "IQVIA", BIIB: "Biogen", A: "Agilent Technologies", BDX: "Becton Dickinson",
  },
  Industrials: {
    EMR: "Emerson Electric", ROK: "Rockwell Automation", PCAR: "PACCAR", CSX: "CSX",
    FDX: "FedEx", URI: "United Rentals", GWW: "W.W. Grainger", ODFL: "Old Dominion Freight Line",
    CTAS: "Cintas", AME: "AMETEK", DOV: "Dover", XYL: "Xylem",
  },
  Materials: {
    PPG: "PPG Industries", LYB: "LyondellBasell", STLD: "Steel Dynamics", CE: "Celanese",
    AVY: "Avery Dennison", AMCR: "Amcor", CCK: "Crown Holdings", AA: "Alcoa", CLF: "Cleveland-Cliffs",
    CMC: "Commercial Metals", RPM: "RPM International", EXP: "Eagle Materials",
  },
  "Real Estate": {
    UDR: "UDR", ESS: "Essex Property Trust", MAA: "Mid-America Apartment Communities",
    CPT: "Camden Property Trust", FRT: "Federal Realty", REG: "Regency Centers", HST: "Host Hotels & Resorts",
    VTR: "Ventas", IRM: "Iron Mountain", NNN: "NNN REIT", CUBE: "CubeSmart", REXR: "Rexford Industrial Realty",
  },
  Utilities: {
    AEE: "Ameren", CMS: "CMS Energy", DTE: "DTE Energy", PPL: "PPL", NI: "NiSource",
    LNT: "Alliant Energy", PNW: "Pinnacle West Capital", IDA: "IDACORP", POR: "Portland General Electric",
    OGE: "OGE Energy", ES: "Eversource Energy", NRG: "NRG Energy",
  },
};

export const PULSE_SCORE_COLUMNS = [
  { key: "movingAverage", label: "MA Alignment", description: "Price alignment with short- and long-term moving averages." },
  { key: "trend", label: "Trend", description: "The strength and consistency of the price trend." },
  { key: "volume", label: "Volume", description: "Volume participation supporting the price move." },
  { key: "range", label: "Range", description: "Price position and behavior within its trading range." },
  { key: "risk", label: "Risk Control", description: "Higher scores indicate healthier, better-controlled risk." },
] as const satisfies readonly { key: AMSAComponentName; label: string; description: string }[];

export type SectorPulseReading = {
  scoring?: StockPulseScoring;
  symbol: string;
  company: string | null;
  score: number;
  state: AMSAState;
  confidence: number;
  close: number | null;
  asOf: string;
  components: Partial<Record<AMSAComponentName, number>>;
};

export type SectorPulseReadings = {
  listedSession?: { date: string; mode: "intraday" | "close" };
  sector: PulseSector;
  generatedAt: string;
  candidateCount: number;
  availableCount: number;
  unavailableCount: number;
  readings: SectorPulseReading[];
};

export function getSectorPulseCandidates(sector: PulseSector): SetupDiscoveryCandidate[] {
  const candidates = new Map<string, SetupDiscoveryCandidate>();
  for (const stockSector of PULSE_SECTORS) {
    const extras = EXTRA_SECTOR_STOCKS[stockSector];
    for (const ticker of [...SECTOR_STOCKS[stockSector], ...Object.keys(extras)]) {
      if (!candidates.has(ticker)) {
        candidates.set(ticker, {
          ticker, name: COMPANY_NAMES[ticker] ?? extras[ticker] ?? null, sector: stockSector,
        });
      }
    }
  }
  return [...candidates.values()].filter((candidate) => candidate.sector === sector);
}

export async function buildSectorPulseReadings(
  candidates: SetupDiscoveryCandidate[],
  sector: PulseSector,
  readPulse: (symbol: string) => Promise<ResolvedCurrentStockPulse>,
): Promise<SectorPulseReadings> {
  const eligible = new Map<string, SetupDiscoveryCandidate>();
  for (const candidate of candidates) {
    const symbol = candidate.ticker.trim().toUpperCase();
    if (
      !/^[A-Z][A-Z0-9.-]{0,11}$/.test(symbol) ||
      candidate.isEtf || candidate.isWarrant || candidate.isPreferred ||
      candidate.isRights || candidate.isUnit ||
      /\b(ETF|ETN|Fund|Warrants?|Preferred|Units?)\b/i.test(candidate.name ?? "") ||
      resolveSector({ symbol, sector: candidate.sector }) !== sector
    ) continue;
    eligible.set(symbol, candidate);
  }

  const entries = [...eligible.entries()];
  const readings: SectorPulseReading[] = [];
  for (let index = 0; index < entries.length; index += 6) {
    const batch = entries.slice(index, index + 6);
    const results = await Promise.allSettled(batch.map(([symbol]) => readPulse(symbol)));
    results.forEach((result, offset) => {
      const [symbol, candidate] = batch[offset];
      if (result.status === "rejected") {
        console.error("Sector Pulse reading unavailable", { symbol, error: result.reason });
        return;
      }
      const { current, pulse } = result.value;
      if (
        !["ready", "partial"].includes(pulse.status) ||
        !Number.isFinite(current.rawPulse) ||
        current.rawPulse < 0 || current.rawPulse > 100
      ) {
        console.error("Sector Pulse reading invalid", { symbol, status: pulse.status });
        return;
      }
      const components: SectorPulseReading["components"] = {};
      for (const component of pulse.components) {
        if (
          component.score !== null && Number.isFinite(component.score) &&
          ["ready", "partial"].includes(component.status)
        ) components[component.component] = component.score;
      }
      readings.push({
        scoring: pulse.scoring,
        symbol,
        company: candidate.name ?? null,
        score: current.rawPulse,
        state: current.label,
        confidence: current.confidence,
        close: pulse.currentPrice,
        asOf: current.asOf,
        components,
      });
    });
  }
  readings.sort((first, second) =>
    second.score - first.score || first.symbol.localeCompare(second.symbol),
  );
  return {
    sector,
    generatedAt: new Date().toISOString(),
    candidateCount: entries.length,
    availableCount: readings.length,
    unavailableCount: entries.length - readings.length,
    readings: readings.slice(0, MAX_SECTOR_READINGS),
  };
}
