"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import SectorPulseReadings from "@/components/vision/SectorPulseReadings";
import { useSigiTier } from "@/hooks/useSigiTier";

export default function PulseReadingsPage(): React.JSX.Element {
  const router = useRouter();
  const { tier, previewActive } = useSigiTier();
  const hasAccess = tier === "smart" || tier === "pro" || previewActive;

  return (
    <main id="pulse-readings" className="mx-auto min-h-dvh max-w-xl space-y-3 px-3 pb-28 pt-[max(1rem,env(safe-area-inset-top))] text-white">
      {hasAccess ? (
        <SectorPulseReadings activeSymbol={null} onSelect={(symbol) => router.push(`/pulse?symbol=${encodeURIComponent(symbol)}`)} />
      ) : (
        <section className="rounded-3xl border border-white/10 bg-[#0b1118] p-5">
          <h1 className="text-2xl font-bold">Pulse Score Readings</h1>
          <p className="mt-2 text-sm text-slate-400">Sector rankings are included with Smart and Pro.</p>
          <Link href="/auth/upgrade?plan=smart&returnTo=%2Fpulse%2Freadings" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-cyan-200">
            Explore Smart
          </Link>
        </section>
      )}
      <Link href="/pulse" className="inline-flex min-h-11 items-center px-3 text-sm font-semibold text-cyan-200">
        Search an individual stock
      </Link>
    </main>
  );
}
