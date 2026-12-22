"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import NewsroomFeed from "@/components/news/NewsroomFeed";
import type { Newsroom } from "@/lib/news/newsroom";

export default function TodayNewsroom({ newsHref }: { newsHref: string }): React.JSX.Element {
  const [feed, setFeed] = useState<Newsroom | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      if (document.hidden) return;
      try {
        const response = await fetch("/api/news/newsroom", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error(`Newsroom HTTP ${response.status}`);
        const data: Newsroom = await response.json();
        if (!Array.isArray(data.stories) || !Array.isArray(data.unavailable)) throw new Error("Invalid newsroom response.");
        if (!controller.signal.aborted) {
          setFeed(data);
          setFailed(false);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("Unable to refresh Today newsroom.", error);
        setFailed(true);
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 120_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, []);
  if (failed) return <p role="status" className="py-4 text-sm text-amber-200">News temporarily unavailable. <Link href={newsHref} className="underline">Open News</Link></p>;
  return feed ? <NewsroomFeed compact feed={feed} newsHref={newsHref} /> : <p role="status" className="py-4 text-sm text-slate-400">Checking headlines...</p>;
}
