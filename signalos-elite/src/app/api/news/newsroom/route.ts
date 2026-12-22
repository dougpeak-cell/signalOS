import { NextResponse } from "next/server";
import { loadNewsroom } from "@/lib/news/newsroom";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(): Promise<NextResponse> {
  try {
    const { feed } = await loadNewsroom();
    return NextResponse.json(feed, { headers });
  } catch (error) {
    console.error("Newsroom request failed.", error instanceof Error ? error.name : "Unknown error");
    return NextResponse.json({ error: "Newsroom unavailable." }, { status: 503, headers });
  }
}
