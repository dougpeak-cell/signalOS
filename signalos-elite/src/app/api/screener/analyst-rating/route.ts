import { NextResponse } from "next/server";
import { FmpDataError } from "@/lib/experts/fmpClient";
import { loadAnalystRating } from "@/lib/experts/loadResearchAlignment";
import { getScreenerAccessTier } from "@/lib/screenerAccess";
import { isAnalystRatingSymbol } from "@/lib/tickerAliases";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const symbol = new URL(request.url).searchParams.get("symbol")?.trim().toUpperCase() ?? "";
  if (!isAnalystRatingSymbol(symbol)) {
    return NextResponse.json({ error: "Enter a valid stock ticker." }, { status: 400 });
  }

  try {
    if (await getScreenerAccessTier() === "free") {
      return NextResponse.json({ error: "Sigi Smart or Pro is required for analyst ratings." }, { status: 403 });
    }
    return NextResponse.json({ rating: await loadAnalystRating(symbol) });
  } catch (error) {
    if (error instanceof FmpDataError) {
      console.warn("Screener analyst rating unavailable:", error.message);
      return NextResponse.json({ error: "Analyst rating unavailable for this stock." }, { status: 503 });
    }
    console.error("Screener analyst rating request failed.");
    return NextResponse.json({ error: "Analyst rating could not be loaded. Please retry." }, { status: 500 });
  }
}
