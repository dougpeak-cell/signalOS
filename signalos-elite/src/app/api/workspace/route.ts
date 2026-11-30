import { NextRequest, NextResponse } from "next/server";
import { resolveCurrentStockPulse } from "@/lib/amsa";
import { getStoredMarketContext } from "@/lib/intelligence/contextStore";
import { calculateDNAAlignment } from "@/lib/vision/dnaAlignment";
import { calculateOpportunityScore } from "@/lib/vision/opportunityScore";
import { getCurrentMarketPhase } from "@/lib/today/marketPhase";
import { getSigiPlanSummaryForCurrentUser } from "@/lib/sigi/settings";
import { hasActiveSmartPreviewForCurrentUser } from "@/lib/sigi/smartPreviewServer";
import { resolveStockTickerAlias } from "@/lib/stocks/symbolAliases";
import {
  getWorkspacePulseMeaning,
  normalizeWorkspaceDirection,
} from "@/lib/workspacePulse";
import type {
  WorkspacePriceStatus,
  WorkspacePulseRadar,
} from "@/types/workspace";

const MARKET_ITEMS = [
  { ticker: "^GSPC", symbol: "SPX", label: "S&P 500" },
  { ticker: "^IXIC", symbol: "IXIC", label: "Nasdaq" },
  { ticker: "^DJI", symbol: "DJI", label: "Dow" },
  { ticker: "^RUT", symbol: "RUT", label: "Russell" },
  { ticker: "^VIX", symbol: "VIX", label: "VIX" },
  { ticker: "^TNX", symbol: "TNX", label: "10Y" },
  { ticker: "X:BTCUSD", symbol: "BTC", label: "BTC" },
  { ticker: "GLD", symbol: "GLD", label: "GLD" },
] as const;

const WORKSPACE_UPSTREAM_TIMEOUT_MS = 10_000;
const FREE_WORKSPACE_EXAMPLES = new Set(["NVDA", "MSFT"]);

type WorkspaceLiveQuote = {
  ticker?: unknown;
  source?: unknown;
  price?: unknown;
  changePercent?: unknown;
  updatedMs?: unknown;
};

function num(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : null;
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim()
    ? value.trim()
    : fallback;
}

function textList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => {
      if (typeof item === "string") return item.trim();
      if (!item || typeof item !== "object") return "";

      const record = item as Record<string, unknown>;
      return text(
        record.description ?? record.reason ?? record.label ?? record.message
      );
    })
    .filter(Boolean);
}

function toIsoTimestamp(value: unknown): string | null {
  const timestamp = num(value);
  if (timestamp === null) return null;

  const normalized = timestamp < 10_000_000_000 ? timestamp * 1_000 : timestamp;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function getPriceStatus(updatedMs: unknown, source: unknown): WorkspacePriceStatus {
  if (!text(source)) return "unavailable";

  const phase = getCurrentMarketPhase();
  if (phase === "postmarket") return "last-close";

  const timestamp = num(updatedMs);
  if (timestamp === null) return "delayed";

  const normalized = timestamp < 10_000_000_000 ? timestamp * 1_000 : timestamp;
  return Date.now() - normalized <= 5 * 60 * 1_000 ? "live" : "delayed";
}

async function safeJson(url: string) {
  try {
    const response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(WORKSPACE_UPSTREAM_TIMEOUT_MS),
      headers: {
        Accept: "application/json",
      },
    });

    if (!response.ok) {
      return null;
    }

    return await response.json();
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const symbol = resolveStockTickerAlias(
    request.nextUrl.searchParams.get("symbol") || "NVDA"
  );
  const [plan, previewActive] = await Promise.all([
    getSigiPlanSummaryForCurrentUser(),
    hasActiveSmartPreviewForCurrentUser(),
  ]);

  if (!plan.hasSmartFeatures && !previewActive && !FREE_WORKSPACE_EXAMPLES.has(symbol)) {
    return NextResponse.json(
      { error: "Stock evaluation is available with Sigi Smart or Pro." },
      { status: 403 }
    );
  }

  const origin = request.nextUrl.origin;
  const storedMarketContextPromise = getStoredMarketContext();
  const liveContextPromise = storedMarketContextPromise.then(async (storedMarketContext) => {
    const watchRows = Array.from(
      new Map(
        storedMarketContext.watchlist
          .map((item) => {
            const watchSymbol = resolveStockTickerAlias(
              typeof item === "string" ? item : item.ticker ?? item.symbol
            );

            return [watchSymbol, { watchSymbol, item }] as const;
          })
          .filter(([watchSymbol]) => Boolean(watchSymbol))
      ).values()
    );
    const watchSymbols = watchRows.map(({ watchSymbol }) => watchSymbol);
    const quoteSymbols = Array.from(new Set([symbol, ...watchSymbols]));
    const liveQuoteRaw = await safeJson(
      `${origin}/api/massive/quotes?tickers=${encodeURIComponent(quoteSymbols.join(","))}`
    );

    return { liveQuoteRaw, watchRows };
  });

  const [
    amsaRaw,
    companyRaw,
    futureResponse,
    marketRaw,
    cryptoRaw,
    radarRaw,
    liveContext,
  ] = await Promise.all([
    safeJson(`${origin}/api/amsa/${encodeURIComponent(symbol)}`),
    safeJson(`${origin}/api/company?ticker=${encodeURIComponent(symbol)}`),
    safeJson(`${origin}/api/amsa/future/${encodeURIComponent(symbol)}`),
    safeJson(
      `${origin}/api/massive/quotes?tickers=${encodeURIComponent(
        MARKET_ITEMS
          .filter((item) => item.symbol !== "BTC")
          .map((item) => item.ticker)
          .join(",")
      )}`
    ),
    safeJson(`${origin}/api/crypto/snapshot?tickers=BTC`),
    safeJson(`${origin}/api/amsa/pulse-radar`),
    liveContextPromise,
  ]);

  if (!amsaRaw) {
    return NextResponse.json(
      {
        error: `No AMSA data found for ${symbol}.`,
      },
      {
        status: 404,
      }
    );
  }

  const pulseRaw = amsaRaw.pulse;
  const components = Array.isArray(pulseRaw?.components)
    ? Object.fromEntries(
        pulseRaw.components.map((component: { component?: string; score?: unknown }) => [
          component.component,
          component.score,
        ])
      )
    : pulseRaw?.components;

  const rawPulse = num(amsaRaw.rawPulse);
  const displayPulse = num(amsaRaw.displayPulse);
  const pulseComponents = Array.isArray(pulseRaw?.components)
    ? pulseRaw.components
    : [];
  const dna = calculateDNAAlignment(pulseComponents);

  const stock = {
    scoring: pulseRaw?.scoring ?? null,
    symbol,
    name: text(
      companyRaw?.name ?? amsaRaw.name ?? amsaRaw.companyName ?? amsaRaw.company,
      symbol
    ),
    description: text(companyRaw?.description) || null,
    sector: text(companyRaw?.sector) || null,
    industry: text(companyRaw?.industry) || null,
    price: null as number | null,
    changePercent: null as number | null,
    priceAsOf: null as string | null,
    priceProvider: null as string | null,
    priceStatus: "unavailable" as WorkspacePriceStatus,
    pulse: displayPulse,
    rawPulse,
    pulseLabel: text(
      amsaRaw.label,
      getWorkspacePulseMeaning(displayPulse).label
    ),
    direction: normalizeWorkspaceDirection(
      amsaRaw.direction ?? amsaRaw.trendDirection ?? pulseRaw?.direction
    ),
    pulseAsOf: text(amsaRaw.asOf) || null,
    pulseSessionDate: text(amsaRaw.sessionDate) || null,
    pulseReadingType:
      amsaRaw.readingType === "live" || amsaRaw.readingType === "verified_daily"
        ? amsaRaw.readingType
        : null,
    confidence: num(
      amsaRaw.confidence ?? amsaRaw.amsaConfidence ?? pulseRaw?.confidence
    ),
    dna,
    opportunity: null as number | null,
    risk: num(amsaRaw.risk ?? amsaRaw.riskScore ?? components?.risk),
    trend: num(
      amsaRaw.trend ?? amsaRaw.dna?.trend ?? amsaRaw.components?.trend ?? components?.trend
    ),
    momentum: num(
      amsaRaw.momentum ??
        amsaRaw.dna?.momentum ??
        amsaRaw.components?.momentum ??
        components?.movingAverage
    ),
    marketStructure: num(
      amsaRaw.marketStructure ??
        amsaRaw.dna?.marketStructure ??
        amsaRaw.components?.marketStructure ??
        components?.range
    ),
    sectorAlignment: num(
      amsaRaw.sectorAlignment ??
        amsaRaw.dna?.sectorAlignment ??
        amsaRaw.components?.sectorAlignment ??
        components?.alignment
    ),
    riskControl: num(
      amsaRaw.riskControl ??
        amsaRaw.dna?.riskControl ??
        amsaRaw.components?.riskControl ??
        components?.risk
    ),
    supportingEvidence: textList(pulseRaw?.reasons),
    riskEvidence: textList(pulseRaw?.invalidationConditions),
    updatedAt: text(amsaRaw.asOf) || null,
  };

  const futureRaw = futureResponse?.futureMap ?? futureResponse;
  const tradePlan = futureRaw?.tradePlan;
  const primaryScenario = futureRaw?.primaryScenario
    ? futureRaw[futureRaw.primaryScenario]
    : null;
  const primaryQuality = primaryScenario?.quality;
  const sectorAlignment = num(
    futureResponse?.alignment?.score ?? primaryQuality?.alignmentScore
  );
  const rewardRisk = num(
    primaryScenario?.riskReward?.rewardToRisk ?? tradePlan?.rewardToRisk
  );

  stock.sectorAlignment = sectorAlignment;
  stock.opportunity = futureRaw
    ? calculateOpportunityScore({
        stockPulse: rawPulse,
        alignment: sectorAlignment,
        bullProbability: num(futureRaw.bullProbability),
        confidence: num(futureRaw.confidence),
        riskControl: num(primaryQuality?.riskControlScore ?? components?.risk),
        rewardRisk,
      })
    : null;

  const futureMap = futureRaw
    ? {
        symbol,
        primaryScenario:
          futureRaw.primaryScenario === "bull" ||
          futureRaw.primaryScenario === "base" ||
          futureRaw.primaryScenario === "bear"
            ? futureRaw.primaryScenario
            : null,
        bullProbability: num(
          futureRaw.bullProbability ?? futureRaw.bull ?? futureRaw.scenarios?.bull
        ),
        baseProbability: num(
          futureRaw.baseProbability ?? futureRaw.base ?? futureRaw.scenarios?.base
        ),
        bearProbability: num(
          futureRaw.bearProbability ?? futureRaw.bear ?? futureRaw.scenarios?.bear
        ),
        referencePrice: num(futureRaw.currentPrice ?? futureRaw.price),
        scenarioAsOf: text(futureRaw.calculatedAt) || null,
        livePrice: null as number | null,
        livePriceAsOf: null as string | null,
        livePriceProvider: null as string | null,
        targetOne: num(
          futureRaw.targetOne ?? futureRaw.targets?.targetOne ?? tradePlan?.targetOne
        ),
        targetTwo: num(
          futureRaw.targetTwo ?? futureRaw.targets?.targetTwo ?? tradePlan?.targetTwo
        ),
        invalidation: num(
          futureRaw.invalidation ??
            futureRaw.invalidationPrice ??
            tradePlan?.invalidationPrice
        ),
        entryLow: num(
          futureRaw.entryLow ?? futureRaw.entryZone?.low ?? tradePlan?.entryZoneLow
        ),
        entryHigh: num(
          futureRaw.entryHigh ?? futureRaw.entryZone?.high ?? tradePlan?.entryZoneHigh
        ),
        expectedMove: num(
          futureRaw.expectedMove?.expectedMovePercent ??
            futureRaw.expectedMove ??
            tradePlan?.expectedMovePercent
        ),
        stopDistance: num(
          futureRaw.stopDistance ?? tradePlan?.stopDistancePercent
        ),
        rewardRisk:
          futureRaw.rewardRisk ??
          futureRaw.rewardToRisk ??
          tradePlan?.rewardToRisk ??
          null,
        scenarioQuality: num(
          futureRaw.scenarioQuality ??
            futureRaw.modelQuality ??
            futureRaw.qualityScore ??
            tradePlan?.qualityScore
        ),
        scenarioLabel: text(
          futureRaw.scenarioLabel ??
            futureRaw.qualityLabel ??
            tradePlan?.qualityLabel,
          "Unclassified"
        ),
        confidence: num(futureRaw.confidence ?? tradePlan?.confidence),
        expectedValue: num(
          futureRaw.expectedValue ?? tradePlan?.expectedValuePercent
        ),
        grade: futureRaw.grade ?? null,
        riskLabel:
          futureRaw.riskLabel ?? futureRaw.risk ?? futureRaw.riskLevel ?? null,
        scenarioConditions: textList(
          primaryScenario?.requirements ?? primaryScenario?.supportingEvidence
        ),
        changeConditions: textList(
          primaryScenario?.conflictingEvidence ?? futureRaw?.missingInputs
        ),
        riskNotes: textList(futureRaw?.riskFactors),
      }
    : null;

  const { liveQuoteRaw, watchRows } = liveContext;

  const liveQuoteMap = new Map<string, WorkspaceLiveQuote>(
    (Array.isArray(liveQuoteRaw?.quotes) ? liveQuoteRaw.quotes : []).map(
      (quote: WorkspaceLiveQuote): [string, WorkspaceLiveQuote] => [
        text(quote.ticker).toUpperCase(),
        quote,
      ]
    )
  );
  const selectedQuote = liveQuoteMap.get(symbol);

  stock.price = num(selectedQuote?.price);
  stock.changePercent = num(selectedQuote?.changePercent);
  stock.priceAsOf = toIsoTimestamp(selectedQuote?.updatedMs);
  stock.priceProvider = selectedQuote
    ? `FMP (${text(selectedQuote.source, "stock")})`
    : null;
  stock.priceStatus = getPriceStatus(selectedQuote?.updatedMs, selectedQuote?.source);

  if (futureMap) {
    futureMap.livePrice = stock.price;
    futureMap.livePriceAsOf = stock.priceAsOf;
    futureMap.livePriceProvider = stock.priceProvider;
  }

  const watchPulseEntries = await Promise.all(
    watchRows.map(async ({ watchSymbol }) => {
      if (watchSymbol === symbol) {
        return [
          watchSymbol,
          {
            pulse: displayPulse,
            direction: stock.direction,
          },
        ] as const;
      }

      try {
        const { current } = await resolveCurrentStockPulse(watchSymbol);

        return [
          watchSymbol,
          {
            pulse: current.displayPulse,
            direction: normalizeWorkspaceDirection(current.direction),
          },
        ] as const;
      } catch {
        return [watchSymbol, null] as const;
      }
    })
  );
  const watchPulseMap = new Map(watchPulseEntries);

  const watchlist = watchRows.map(({ watchSymbol, item }) => {
    const quote = liveQuoteMap.get(watchSymbol);
    const storedItem = typeof item === "string" ? null : item;
    const currentPulse = watchPulseMap.get(watchSymbol);

    return {
      symbol: watchSymbol,
      name: text(storedItem?.name, watchSymbol),
      price: num(quote?.price),
      changePercent: num(quote?.changePercent),
      priceAsOf: toIsoTimestamp(quote?.updatedMs),
      priceProvider: quote
        ? `FMP (${text(quote.source, "stock")})`
        : null,
      priceStatus: getPriceStatus(quote?.updatedMs, quote?.source),
      pulse:
        currentPulse?.pulse ??
        num(storedItem?.score ?? storedItem?.masterScore ?? storedItem?.conviction),
      direction:
        currentPulse?.direction ?? normalizeWorkspaceDirection(storedItem?.signal),
    };
  });

  const marketQuotes = Array.isArray(marketRaw?.quotes) ? marketRaw.quotes : [];
  const marketQuoteMap = new Map(
    marketQuotes.map((quote: { ticker?: unknown }) => [text(quote.ticker), quote])
  );
  const bitcoinQuote = Array.isArray(cryptoRaw?.rows)
    ? cryptoRaw.rows.find((row: { symbol?: unknown }) => text(row.symbol) === "BTC")
    : null;

  const market = MARKET_ITEMS.map((item) => {
    const quote = item.symbol === "BTC"
      ? bitcoinQuote ?? marketQuoteMap.get(item.ticker)
      : marketQuoteMap.get(item.ticker);

    return {
      symbol: item.symbol,
      label: item.label,
      price: num(quote?.price ?? quote?.currentPrice),
      changePercent: num(quote?.changePercent ?? quote?.changePct),
    };
  });

  const radar: WorkspacePulseRadar = {
    highest: Array.isArray(radarRaw?.highest) ? radarRaw.highest : [],
    improved: Array.isArray(radarRaw?.improved) ? radarRaw.improved : [],
    warnings: Array.isArray(radarRaw?.warnings) ? radarRaw.warnings : [],
    asOf: text(radarRaw?.asOf) || null,
  };

  return NextResponse.json({
    stock,
    futureMap,
    watchlist,
    market,
    radar,
  });
}