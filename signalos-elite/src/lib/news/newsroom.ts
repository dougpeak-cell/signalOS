import { fetchFmpRows, FmpDataError, type FmpRow } from "@/lib/experts/fmpClient";
import { getStoredMarketContext } from "@/lib/intelligence/contextStore";
import { parseFmpDate } from "@/lib/market/fmpData";
import type { NewsItem } from "@/lib/news";
import { fetchFreeNewsForWatchlist, fetchTopFreeMarketNews } from "@/lib/news/fetchFreeNews";
import { formatNewsAgeLabel } from "@/lib/news/normalizeBenzingaNews";
import { getSigiSettingsViewForCurrentUser } from "@/lib/sigi/settings";
import { isAnalystRatingSymbol } from "@/lib/tickerAliases";

type Detail = { firm: string; action: string; previous: string | null; rating: string | null; target: number | null };
export type NewsStory = {
  title: string;
  publisher: string;
  url: string;
  published: number;
  age: string;
  symbol: string | null;
  personal: "Portfolio" | "Watchlist" | null;
  analyst: boolean;
  earnings: boolean;
  market: boolean;
  details: Detail[];
};

export type Newsroom = {
  stories: NewsStory[];
  hasStocks: boolean;
  pro: boolean;
  unavailable: string[];
  limited: boolean;
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function symbols(values: unknown[]): string[] {
  return [...new Set(values.map(value => {
    if (value && typeof value === "object") {
      value = ("ticker" in value && value.ticker) || ("symbol" in value && value.symbol);
    }
    return text(value).toUpperCase();
  }).filter(isAnalystRatingSymbol))];
}

const actions = new Map([["upgrade", "Upgrade"], ["downgrade", "Downgrade"], ["initialise", "Coverage initiated"], ["hold", "Maintained"]]);

function detail(row: FmpRow): Detail | null {
  const firm = text(row.gradingCompany) || text(row.analystCompany);
  if (!firm) return null;
  const target = typeof row.priceTarget === "number" && Number.isFinite(row.priceTarget) && row.priceTarget > 0
    ? row.priceTarget : null;
  const rating = text(row.newGrade) || null;
  if (!rating && !target) return null;
  return {
    firm, target, rating, previous: text(row.previousGrade) || null,
    action: target ? "Price target" : actions.get(text(row.action).toLowerCase()) ?? "Rating",
  };
}

export function buildStories(news: NewsItem[], calls: FmpRow[], watchlist: string[], portfolio: string[], pro: boolean, now: Date): NewsStory[] {
  const stories = new Map<string, NewsStory>();
  const headlines = new Map<string, NewsStory>();
  function add(title: string, publisher: string, url: string, published: number | null, tickers: string[], call?: FmpRow) {
    if (!title || !publisher || !/^https?:\/\//i.test(url) || !URL.canParse(url) || published == null ||
      !Number.isFinite(published) || published > now.getTime() || now.getTime() - published > 72 * 3600_000) return;
    const held = tickers.find(ticker => portfolio.includes(ticker));
    const watched = tickers.find(ticker => watchlist.includes(ticker));
    const symbol = held ?? watched ?? tickers[0] ?? null;
    const personal = held ? "Portfolio" : watched ? "Watchlist" : null;
    const normalized = title.toLowerCase().replace(/\s+/g, " ");
    const key = `${symbol}:${normalized}`;
    const existing = stories.get(url) ?? headlines.get(key);
    const info = call && pro ? detail(call) : null;
    if (existing) {
      if ((!existing.personal && personal) || (existing.personal === "Watchlist" && held)) {
        if (existing.symbol !== symbol) existing.details = [];
        existing.personal = personal;
        existing.symbol = symbol;
      }
      if (info && symbol === existing.symbol && !existing.details.some(item => item.firm === info.firm && item.action === info.action)) {
        existing.details.push(info);
      }
      if (!call) existing.market = true;
      return;
    }
    const story: NewsStory = {
      title, publisher, url, published, symbol, personal,
      age: formatNewsAgeLabel(new Date(published).toISOString(), now),
      analyst: Boolean(call) || /\b(?:analysts?|price targets?|initiates? coverage|brokerages?|wall street ratings?)\b/i.test(title),
      earnings: /\b(?:earnings|eps|quarterly results|guidance|profit forecasts?)\b/i.test(title),
      market: !call, details: info ? [info] : [],
    };
    stories.set(url, story);
    headlines.set(key, story);
  }
  for (const row of calls) {
    const tickers = symbols([row.symbol]);
    if (tickers.length) add(text(row.newsTitle), text(row.newsPublisher), text(row.newsURL), parseFmpDate(row.publishedDate), tickers, row);
  }
  for (const item of news) {
    add(item.headline.trim(), item.source.trim(), item.url.trim(), Date.parse(item.rawPublishedAt ?? ""), symbols(item.providerTickers ?? []));
  }
  return [...stories.values()].sort((a, b) => b.published - a.published);
}

export async function loadNewsroom(): Promise<{
  feed: Newsroom; market: NewsItem[]; watchlist: string[]; portfolio: string[];
}> {
  const unavailable: string[] = [];
  async function source<T>(label: string, request: Promise<T[]>): Promise<T[]> {
    try {
      return await request;
    } catch (error) {
      if (!(error instanceof FmpDataError)) throw error;
      console.warn(`Newsroom: ${label} unavailable`, error.status);
      unavailable.push(label);
      return [];
    }
  }
  const [context, settings] = await Promise.all([getStoredMarketContext(), getSigiSettingsViewForCurrentUser()]);
  const watchlist = context.userId ? symbols(context.watchlist) : [];
  const portfolio = context.userId ? symbols(context.portfolio) : [];
  const tracked = [...new Set([...portfolio, ...watchlist])];
  const batch = tracked.slice(0, 50).sort();
  const [latest, personal, grades, targets] = await Promise.all([
    source("Market news", fetchTopFreeMarketNews({ limit: 100, lookbackHours: 72 })),
    source("Your stocks", fetchFreeNewsForWatchlist(batch, { limit: 100, lookbackHours: 72 })),
    source("Ratings", fetchFmpRows("grades-latest-news", { limit: "100" }, 300)),
    source("Targets", fetchFmpRows("price-target-latest-news", { limit: "100" }, 300)),
  ]);
  const now = new Date();
  const articles = [...latest, ...personal];
  const stories = buildStories(articles, [...grades, ...targets], watchlist, portfolio, settings.hasProFeatures, now);
  const sources = new Map(articles.map(item => [item.url, item]));
  const market = stories.flatMap(story => {
    const article = sources.get(story.url);
    return article && now.getTime() - story.published <= 24 * 3600_000
      ? [{ ...article, tickers: symbols(article.providerTickers ?? []) }] : [];
  });
  return {
    feed: { stories, pro: settings.hasProFeatures, hasStocks: tracked.length > 0, limited: tracked.length > batch.length, unavailable },
    market, watchlist, portfolio,
  };
}
