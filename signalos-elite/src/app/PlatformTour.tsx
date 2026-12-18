"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import {
  Activity, ArrowUpRight, BookOpen, BriefcaseBusiness, ChartCandlestick, ChevronRight,
  Coins, Expand, Newspaper, ScanSearch, Users, type LucideIcon,
} from "lucide-react";

type Screen = {
  title: string;
  text: string;
  image: string;
  mobile?: string;
  href: string;
};

const groups: { name: string; icon: LucideIcon; screens: Screen[] }[] = [
  {
    name: "Experts", icon: Users, screens: [
      { title: "Earnings", text: "Compare reported earnings and revenue with estimates. Look back over eight reports to see how often a company beat expectations.", image: "/landing/earnings-desktop.webp", mobile: "/landing/earnings-mobile.webp", href: "/experts?symbol=MU" },
      { title: "Analyst ratings", text: "See the range of price targets, recent upgrades and downgrades, and forward estimates for one stock.", image: "/landing/analyst-desktop.webp", mobile: "/landing/analyst-mobile.webp", href: "/experts?symbol=MU" },
      { title: "Experts desk", text: "Compare Wall Street ratings with reported insider trades, fund holdings and Senate disclosures.", image: "/landing/experts.png", href: "/experts" },
    ],
  },
  {
    name: "Pulse", icon: Activity, screens: [
      { title: "Stock Pulse", text: "Trace a stock’s score over time and see how trend, structure, participation, range strength and risk contribute to the reading.", image: "/landing/pulse-desktop.webp", mobile: "/landing/pulse-mobile.webp", href: "/pulse?symbol=NVDA" },
    ],
  },
  {
    name: "Today & news", icon: Newspaper, screens: [
      { title: "Morning briefing", text: "Start with the market story of the day and the companies behind it.", image: "/landing/hero-today2.png", mobile: "/images/today-market-thesis-mobile.png", href: "/today" },
      { title: "Ask Sigi", text: "Ask a follow-up question about a stock, market conditions or a term you’ve never seen.", image: "/landing/sigi-smart.png", href: "/today" },
      { title: "Market news", text: "Follow company news and see which tickers each story affects.", image: "/landing/news-page.png", href: "/news" },
    ],
  },
  {
    name: "Stock discovery", icon: ScanSearch, screens: [
      { title: "Screener", text: "Compare ranked stocks by score, momentum and price movement, then narrow the list to ideas worth researching.", image: "/landing/best-stocks.png", mobile: "/images/best-stocks-screener-mobile.png", href: "/screener" },
      { title: "Stocks", text: "Look up a company, open its chart and save it to your watchlist.", image: "/landing/stocks-page.png", href: "/stocks" },
      { title: "Top setups", text: "Review the evidence behind ranked setups before opening an individual chart.", image: "/landing/top-setups.png", href: "/stocks" },
    ],
  },
  {
    name: "Charts & workspace", icon: ChartCandlestick, screens: [
      { title: "Live charts", text: "Read price action alongside volume, moving averages and key levels.", image: "/landing/live-candle.png", mobile: "/images/mobile-live-charts.png", href: "/stocks/NVDA" },
      { title: "Workspace", text: "Keep your chart, indicators and Sigi research together in a dedicated workspace.", image: "/landing/workspace.png", href: "/workspace" },
    ],
  },
  {
    name: "Watchlist & portfolio", icon: BriefcaseBusiness, screens: [
      { title: "Watchlist", text: "Keep companies you’re researching in one place and check what has changed since your last visit.", image: "/images/quickview-watchlist-mobile.png", href: "/watchlist?quickView=1" },
      { title: "Portfolio", text: "Review positions, market value and daily changes in a quick view designed for your phone.", image: "/images/quickview-portfolio-mobile.png", href: "/portfolio?quickView=1" },
    ],
  },
  {
    name: "Crypto", icon: Coins, screens: [
      { title: "Crypto markets", text: "Follow crypto price moves, momentum and volume across the market.", image: "/landing/crypto-command.png", href: "/crypto" },
      { title: "Crypto watchlist", text: "Track digital assets separately from your stock watchlist.", image: "/landing/crypto-watchlist.png", href: "/crypto/watchlist" },
      { title: "DeFi", text: "Compare decentralized finance tokens and liquidity trends.", image: "/landing/defi-board.png", href: "/crypto" },
      { title: "Real-world assets", text: "Explore crypto projects connected to real-world assets.", image: "/landing/rwa-board.png", href: "/crypto" },
      { title: "Meme coins", text: "Monitor price and volume shifts among community-driven tokens.", image: "/landing/meme-board.png", href: "/crypto" },
    ],
  },
  {
    name: "Education", icon: BookOpen, screens: [
      { title: "Encyclopedia", text: "Look up market terms, signals and chart indicators in plain language.", image: "/landing/education.png", mobile: "/images/education-mobile.png", href: "/education" },
      { title: "Healthy Wealth", text: "Explore the principles of patience, discipline and stewardship behind SigiOS.", image: "/landing/healthy-wealth.png", href: "/about" },
    ],
  },
];

export default function PlatformTour(): React.JSX.Element {
  const [group, setGroup] = useState(groups[0]);
  const [screen, setScreen] = useState(group.screens[0]);
  function choose(next: typeof group) {
    setGroup(next);
    setScreen(next.screens[0]);
  }

  return (
    <section id="features" aria-labelledby="tour-heading" className="scroll-mt-3 py-8 lg:py-16">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-teal-200">Platform tour</p>
          <h2 id="tour-heading" className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Explore SigiOS Elite</h2>
        </div>
        <a href="#pricing" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-teal-200 hover:underline">Compare plans <ChevronRight size={16} /></a>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-8">
        <select aria-label="Platform area" value={group.name} onChange={event => choose(groups[event.currentTarget.selectedIndex])}
          className="min-h-12 w-full rounded-xl border border-teal-200/30 bg-[#0b2025] px-3 font-semibold text-teal-100 lg:hidden">
          {groups.map(item => <option key={item.name}>{item.name}</option>)}
        </select>
        <div className="hidden gap-1 lg:grid" role="group" aria-label="Platform area">
          {groups.map(({ name, icon: Icon }, index) => (
            <button key={name} type="button" aria-pressed={group.name === name} onClick={() => choose(groups[index])}
              className="flex min-h-14 items-center gap-3 rounded-xl border border-transparent px-4 text-left text-sm font-semibold text-slate-300 hover:bg-white/5 aria-pressed:border-teal-200/20 aria-pressed:bg-teal-200/10 aria-pressed:text-teal-100">
              <Icon size={19} aria-hidden />{name}
              {group.name === name && <ChevronRight size={16} className="ml-auto" aria-hidden />}
            </button>
          ))}
        </div>
        <div className="min-w-0 rounded-3xl border border-teal-200/15 bg-[#08151d] p-4 sm:p-6">
          <div role="group" aria-label={`${group.name} previews`} className="flex flex-wrap gap-1">
            {group.screens.length > 1 ? group.screens.map(item => (
              <button type="button" key={item.title} aria-pressed={item === screen} onClick={() => setScreen(item)}
                className="min-h-11 rounded-xl px-3 text-sm font-semibold text-slate-300 hover:text-white aria-pressed:bg-teal-200 aria-pressed:text-[#03201e]">
                {item.title}
              </button>
            )) : <h3 className="text-xl font-semibold">{screen.title}</h3>}
          </div>
          <div aria-live="polite">
            <p className="my-4 max-w-2xl text-sm leading-6 text-slate-300 sm:text-base">{screen.text}</p>
            <div className="overflow-hidden rounded-xl border border-white/10 bg-[#020712]">
              <a key={screen.image} href={screen.image} target="_blank" rel="noopener noreferrer"
                aria-label={`Open full ${screen.title} screenshot in a new tab`}
                className={`relative cursor-zoom-in ${screen.mobile ? "hidden sm:block" : "block"}`}>
                <Image src={screen.image} alt={`SigiOS ${screen.title} preview`} width={1200} height={800} unoptimized={screen.image.endsWith(".webp")}
                  sizes="(min-width: 1280px) 960px, 94vw" className="h-auto max-h-[32rem] w-full object-contain" />
                <Expand aria-hidden className="absolute right-2 bottom-2 size-9 rounded-lg border border-white/20 bg-black/80 p-2 text-white" />
              </a>
              {screen.mobile && <a key={screen.mobile} href={screen.mobile} target="_blank" rel="noopener noreferrer"
                aria-label={`Open full ${screen.title} screenshot in a new tab`} className="relative block max-h-[24rem] overflow-hidden sm:hidden">
                <Image src={screen.mobile} alt={`SigiOS ${screen.title} on mobile`} width={390} height={800} unoptimized={screen.mobile.endsWith(".webp")}
                  sizes="(max-width: 639px) 92vw, 1px" className="h-auto w-full" />
                <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-linear-to-t from-black via-black/90 to-transparent pt-8 pb-3 text-sm font-semibold"><Expand size={16} /> View full screen</span>
              </a>}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3">
            <p className="text-xs text-slate-400">Example screens · Not live quotes</p>
            <Link prefetch={false} href={screen.href} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-teal-200 hover:underline">Explore {group.name} <ArrowUpRight size={16} /></Link>
          </div>
        </div>
      </div>
    </section>
  );
}
