import { NextRequest, NextResponse } from "next/server";
import { resolveCurrentStockPulse } from "@/lib/amsa/get-current-stock-pulse";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import {
  buildSectorPulseReadings,
  getSectorPulseCandidates,
  PULSE_SECTORS,
  type PulseSector,
  type SectorPulseReadings,
} from "@/lib/vision/sector-pulse";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const cache = new Map<PulseSector, { expiresAt: number; value: Promise<SectorPulseReadings> }>();

export async function GET(request: NextRequest): Promise<NextResponse> {
  const sector = PULSE_SECTORS.find(
    (value) => value === request.nextUrl.searchParams.get("sector"),
  );
  if (!sector) {
    return NextResponse.json({ error: "Select a supported stock sector." }, { status: 400 });
  }

  if (process.env.VISION_LISTED_PULSE_ENABLED === "true") {
    try {
      const { data, error } = await createSupabaseAdminClient().from("vision_sector_rankings")
        .select("payload").eq("sector", sector).maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return NextResponse.json({ error: "Waiting for the first listed-stock ranking." }, { status: 503 });
      return NextResponse.json(data.payload, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      console.error("Listed-stock rankings unavailable", { sector, error });
      return NextResponse.json({ error: "Published listed-stock rankings could not be loaded." }, { status: 503 });
    }
  }

  let cached = cache.get(sector);
  if (!cached || cached.expiresAt <= Date.now()) {
    const value = buildSectorPulseReadings(
      getSectorPulseCandidates(sector), sector, resolveCurrentStockPulse,
    );
    cached = { expiresAt: Date.now() + 60_000, value };
    cache.set(sector, cached);
  }
  try {
    const payload = await cached.value;
    return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (cache.get(sector) === cached) cache.delete(sector);
    console.error("Sector Pulse rankings failed", { sector, error });
    return NextResponse.json(
      { error: "Sector Pulse readings could not be loaded. Please try again." },
      { status: 502 },
    );
  }
}
