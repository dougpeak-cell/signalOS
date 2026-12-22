"use client";

import Link from "next/link";
import { ArrowUpRight, ChevronRight, Newspaper } from "lucide-react";
import { useState } from "react";
import type { Newsroom, NewsStory } from "@/lib/news/newsroom";
import WatchlistToggleButton from "@/components/watchlist/WatchlistToggleButton";

const filters = ["For You", "Latest", "Analysts", "Earnings", "Markets"] as const;
type Filter = typeof filters[number];

function AnalystDetail({ item }: { item: NewsStory["details"][number] }): React.JSX.Element {
  const previous = item.previous && item.previous !== item.rating ? `${item.previous} → ` : "";
  const value = item.target != null
    ? item.target.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })
    : `${previous}${item.rating}`;
  return <div className="py-3">
    <p className="font-semibold text-slate-100">{item.firm}</p>
    <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
      <span className={item.action === "Upgrade" ? "text-emerald-300" : item.action === "Downgrade" ? "text-rose-300" : "text-cyan-200"}>{item.action}</span>
      <span className="font-medium text-white tabular-nums">{value}</span>
    </div>
  </div>;
}

function Story({ story, pro }: { story: NewsStory; pro: boolean }): React.JSX.Element {
  const { symbol, personal, title, publisher, age, url, details } = story;
  return <article className="min-w-0 py-4 [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center gap-2 text-xs">
      {symbol && <Link prefetch={false} href={`/stocks/${symbol}`} className="rounded-md bg-cyan-300/10 px-2 py-1 font-mono font-bold text-cyan-200">{symbol}</Link>}
      {personal && <span className="font-medium text-teal-200">{personal}</span>}
      {story.analyst && <span className="text-violet-200">Analyst</span>}
      {story.earnings && <span className="text-amber-200">Earnings</span>}
      <time className="ml-auto text-slate-400" dateTime={new Date(story.published).toISOString()}>{age}</time>
    </div>
    <a href={url} target="_blank" rel="noopener noreferrer" className="group mt-2 block hover:text-cyan-100">
      <h3 className="text-base font-semibold leading-snug text-slate-50 group-hover:text-cyan-100">{title}</h3>
      <span className="mt-1.5 inline-flex items-center gap-1 text-xs text-slate-400">{publisher} <ArrowUpRight size={14} aria-hidden /></span>
    </a>
    {pro && details.length > 0 && <div className="mt-3 rounded-xl border border-white/10 bg-white/5 px-3 text-sm">
      <AnalystDetail item={details[0]} />
      {details.length > 1 && <details className="border-t border-white/10">
        <summary className="min-h-11 cursor-pointer py-3 text-xs text-cyan-200">More analyst updates ({details.length - 1})</summary>
        {details.slice(1).map(item => <AnalystDetail key={`${item.firm}:${item.action}`} item={item} />)}
      </details>}
    </div>}
    {symbol && <div className="mt-1 flex flex-wrap items-center gap-x-4 text-xs font-semibold text-cyan-200">
      <Link prefetch={false} href={`/pulse?symbol=${symbol}`} className="inline-flex min-h-11 items-center">Check Pulse</Link>
      {pro && <Link prefetch={false} href={`/experts?symbol=${symbol}`} className="inline-flex min-h-11 items-center">Research <ChevronRight size={14} /></Link>}
      {personal !== "Watchlist" && <WatchlistToggleButton key={symbol} ticker={symbol} compact />}
    </div>}
  </article>;
}

export default function NewsroomFeed({ feed, compact = false, initialFilter, newsHref = "/news" }: {
  feed: Newsroom; compact?: boolean; initialFilter?: string; newsHref?: string;
}): React.JSX.Element {
  const [filter, setFilter] = useState<Filter>(() => filters.find(name => name === initialFilter) ??
    (feed.stories.some(item => item.personal) ? "For You" : "Latest"));
  const [limit, setLimit] = useState(6);
  const stories = feed.stories.filter(item => {
    switch (filter) {
      case "For You": return item.personal != null;
      case "Analysts": return item.analyst;
      case "Earnings": return item.earnings;
      case "Markets": return item.market;
      case "Latest": return true;
    }
  });
  const shown = compact ? 3 : limit;
  const href = `${newsHref}${newsHref.includes("?") ? "&" : "?"}feed=${encodeURIComponent(filter)}#newsroom`;
  return <section id="newsroom" aria-label="Sigi newsroom" className="min-w-0 scroll-mt-28 rounded-2xl border border-cyan-200/15 bg-[#06111b] px-4 py-3 text-white sm:px-6">
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><Newspaper size={18} className="text-cyan-200" />Sigi Newsroom</h2>
      {compact && <Link prefetch={false} href={href} className="inline-flex min-h-11 items-center text-xs font-semibold text-cyan-200">All news <ChevronRight size={15} /></Link>}
    </div>
    <p className="mt-1 text-xs leading-5 text-slate-400">Past 72 hours · FMP and linked publishers</p>
    <div role="group" aria-label="Filter headlines" className="mt-3 flex flex-wrap gap-1">
      {filters.map(name => <button key={name} type="button" aria-pressed={name === filter}
        onClick={() => { setFilter(name); setLimit(6); }}
        className="min-h-11 rounded-lg bg-white/5 px-2.5 text-xs font-semibold text-slate-300 aria-pressed:bg-cyan-200 aria-pressed:text-slate-950 sm:px-4">{name}</button>)}
    </div>
    {feed.unavailable.length > 0 && <p role="status" className="mt-3 text-xs text-amber-200">Unavailable: {feed.unavailable.join(", ")}.</p>}
    {filter === "For You" && <p className="mt-3 text-xs leading-5 text-slate-400">
      {feed.hasStocks ? "Matches your synced portfolio and watchlist." : "Sign in and save stocks to personalize your feed."}
      {feed.limited && " Direct headline requests cover the first 50 stocks, holdings first."}
    </p>}
    {filter === "Analysts" && !feed.pro && <Link href="/auth/upgrade?plan=pro" className="mt-3 inline-flex min-h-11 items-center text-xs text-cyan-200">See rating changes and price targets with Pro →</Link>}
    <div className="mt-2 divide-y divide-white/10">
      {stories.slice(0, shown).map(story => <Story key={story.url} story={story} pro={feed.pro} />)}
    </div>
    {!stories.length && <p role="status" className="py-4 text-sm text-slate-300">No matching headlines in the available feed.</p>}
    {!compact && stories.length > shown && <button type="button" onClick={() => setLimit(shown + 6)} className="min-h-11 w-full rounded-xl bg-white/5 text-sm text-cyan-200">Show more headlines</button>}
  </section>;
}
