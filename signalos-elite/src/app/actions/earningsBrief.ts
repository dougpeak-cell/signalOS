"use server";

import { getEarningsBrief, type BriefResult } from "@/lib/experts/earningsBrief";
import { getSigiSettingsViewForCurrentUser } from "@/lib/sigi/settings";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAnalystRatingSymbol, normalizeTicker } from "@/lib/tickerAliases";

export async function requestEarningsBrief(ticker: string): Promise<BriefResult> {
  const symbol = typeof ticker === "string" ? normalizeTicker(ticker) : "";
  if (!isAnalystRatingSymbol(symbol)) return { error: "Invalid ticker." };
  try {
    const settings = await getSigiSettingsViewForCurrentUser({ bypassProfileCache: true });
    if (!settings.hasProFeatures || !settings.isSignedIn) return { error: "Sign in with Sigi Pro to access briefs." };
    const db = await createSupabaseServerClient();
    const { data, error } = await db.auth.getUser();
    if (error || !data.user) return { error: "Sign in again to access briefs." };
    return await getEarningsBrief(symbol, data.user.id);
  } catch (error) {
    console.error("Earnings brief request failed.", error instanceof Error ? error.name : "Unknown error");
    return { error: "The brief is temporarily unavailable. Check again in 10 minutes." };
  }
}
