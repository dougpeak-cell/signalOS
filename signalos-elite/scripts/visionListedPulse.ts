import { setTimeout as delay } from "node:timers/promises";
import { supabaseAdmin } from "./ingest/_supabase";
import { resolveCurrentStockPulse } from "@/lib/amsa/get-current-stock-pulse";
import { loadStockFundamentals } from "@/lib/fundamentals/loadStockFundamentals";
import { getFmpQuoteMap } from "@/lib/market/fmpData";
import { getHistoryBars } from "@/lib/market/historyBars";
import { buildSectorPulseReadings, PULSE_SECTORS } from "@/lib/vision/sector-pulse";
import { loadListedUniverse } from "@/lib/vision/listed-universe";
import { listedSession, quoteSessionBar } from "@/lib/vision/listed-session";

async function main(): Promise<void> {
  const start = new Date();
  const session = listedSession(start);
  if (!session) {
    console.info("Outside the weekday Vision ranking window.");
    return;
  }
  const universe = await loadListedUniverse();
  const quotes = session.mode === "intraday" ? await getFmpQuoteMap(universe.map(({ ticker }) => ticker), true) : null;
  const captured = new Date();
  if (listedSession(captured)?.mode !== session.mode) throw new Error("Session changed during quote capture; retry.");
  const snapshots = [];
  for (const sector of PULSE_SECTORS) {
    const stocks = universe.filter((stock) => stock.sector === sector);
    let nextStart = 0;
    const ranking = await buildSectorPulseReadings(stocks, sector, async (symbol) => {
      // Stagger the existing six-worker batches rather than bursting history and ratio requests.
      const slot = Math.max(Date.now(), nextStart);
      nextStart = slot + 500;
      await delay(slot - Date.now());
      const sessionBar = quotes ? quoteSessionBar(quotes.get(symbol), captured) : undefined;
      const fundamentals = await loadStockFundamentals(symbol, sector);
      const reading = await resolveCurrentStockPulse(symbol, { now: captured, fundamentals, sessionBar,
        loadHistory: (ticker) => getHistoryBars(ticker, "1y", { throwOnError: true, listedStock: true }),
      });
      if (reading.current.sessionDate !== session.date) throw new Error("No reading for the requested session.");
      return reading;
    });
    if (!ranking.availableCount) throw new Error(`No ${session.date} ${session.mode} readings in ${sector}; keeping previous publication.`);
    snapshots.push({ sector, captured_at: captured.toISOString(), payload: { ...ranking, listedSession: session } });
  }
  const { error } = await supabaseAdmin.from("vision_sector_rankings").upsert(snapshots, { onConflict: "sector" });
  if (error) throw new Error(`Vision rankings publication failed: ${error.message}`);
  console.info(`Published ${session.date} ${session.mode} rankings for ${snapshots.length} sectors.`);
}

main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
