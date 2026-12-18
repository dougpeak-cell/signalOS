import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Activity, ArrowDown, ArrowRight, ArrowUpRight } from "lucide-react";
import MobilePulseExperience from "@/components/mobile/MobilePulseExperience";
import LandingPricingCards from "./LandingPricingCards";
import PlatformTour from "./PlatformTour";

export const metadata: Metadata = {
  title: "SigiOS Elite | Stock research, market signals and portfolio tracking",
  description: "Explore a stock's Pulse, compare earnings with analyst expectations, and follow your watchlist and portfolio with SigiOS.",
};

const account = "/auth?next=%2Ftoday";
const primary = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-teal-200 px-5 text-sm font-bold text-[#03201e] transition hover:bg-teal-100";

function DesktopIntro(): React.JSX.Element {
  return (
    <div className="hidden border-b border-teal-200/10 bg-[radial-gradient(ellipse_at_78%_50%,#0c373b,transparent_58%)] lg:block">
      <div className="mx-auto max-w-[1440px] px-10 xl:px-16">
        <nav aria-label="Landing navigation" className="flex items-center justify-between gap-6 border-b border-white/10 py-5 text-sm">
          <div className="flex items-center gap-3 text-xl font-bold">
            <Activity aria-hidden className="size-10 rounded-xl border border-teal-200/20 bg-teal-300/10 p-2 text-teal-200" />
            SigiOS <span className="text-xs uppercase tracking-[0.2em] text-teal-200">Elite</span>
          </div>
          <div className="flex gap-8 text-slate-300">
            <a href="#features" className="hover:text-teal-200">Platform tour</a>
            <a href="#pricing" className="hover:text-teal-200">Pricing</a>
            <Link href="/about" className="hover:text-teal-200">Our mission</Link>
          </div>
          <div className="flex items-center gap-6">
            <Link href={account} className="hover:text-teal-200">Sign in</Link>
            <Link href={account} className={primary}>Start free <ArrowUpRight size={16} /></Link>
          </div>
        </nav>
        <main className="grid grid-cols-[0.83fr_1.17fr] items-center gap-10 py-20 xl:gap-16 xl:py-24">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-teal-200">Stock research for everyday investors</p>
            <h1 className="mt-5 text-[clamp(3.5rem,5.6vw,5.25rem)] font-semibold leading-[1.02] tracking-[-0.055em]">
              Look beyond<br /><span className="text-teal-200">the price.</span>
            </h1>
            <p className="mt-6 max-w-lg text-lg leading-8 text-slate-300">
              See what’s driving a stock, how its earnings compare with expectations, and where it fits in your portfolio. Ask Sigi to explain what changed.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-5">
              <Link href={account} className={primary}>Create free account <ArrowRight size={17} /></Link>
              <a href="#features" className="inline-flex min-h-12 items-center gap-2 text-sm font-semibold hover:text-teal-200">Tour the platform <ArrowDown size={16} /></a>
            </div>
            <p className="mt-3 text-sm text-slate-400">No credit card required for a free account.</p>
          </div>
          <figure className="min-w-0 rounded-3xl border border-teal-200/20 bg-[#030a0d] p-5 shadow-[0_32px_80px_#0006] xl:p-7">
            <figcaption className="mb-6 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-lg font-semibold"><Activity className="text-teal-200" size={21} /> Sigi Pulse</div>
              <span className="text-xs text-slate-400">Example · Dec 17, 2026</span>
            </figcaption>
            <Image src="/landing/pulse-desktop.webp" width={1056} height={344} unoptimized
              alt="NVIDIA Pulse history and breakdown of structure, trend, participation, range strength and risk control"
              className="h-auto w-full" />
            <div className="mt-6 border-t border-white/10 pt-5">
              <p className="text-sm leading-6 text-slate-300">
                <strong className="text-white">What stands out?</strong> NVIDIA’s participation score was 72, but its trend scored just 26. The overall reading was balanced.
              </p>
              <Link href="/pulse?symbol=NVDA" prefetch={false} className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-teal-200 hover:underline">
                Check NVIDIA’s latest Pulse <ArrowUpRight size={16} />
              </Link>
            </div>
          </figure>
        </main>
      </div>
    </div>
  );
}

export default function LandingPage(): React.JSX.Element {
  return (
    <div className="min-h-screen bg-[#030a0d] text-white">
      <div className="lg:hidden">
        <MobilePulseExperience searchPreview={
          <figure className="py-5">
            <figcaption className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">A sample reading</span>
              <span className="text-xs text-slate-400">Dec 17, 2026 · Not live</span>
            </figcaption>
            <Image src="/landing/pulse-mobile.webp" width={350} height={648} unoptimized
              className="mx-auto block h-auto w-full max-w-sm" alt="Sample NVIDIA Pulse: a balanced 49 out of 100, with its history and five contributing factors" />
          </figure>
        } afterSearch={
          <nav aria-label="Explore SigiOS" className="mt-2 flex flex-wrap items-center gap-x-5 text-sm font-semibold text-teal-200">
            <a href="#features" className="inline-flex min-h-11 items-center gap-1">Platform tour <ArrowDown size={14} /></a>
            <a href="#pricing" className="inline-flex min-h-11 items-center">Pricing</a>
            <Link href={account} className="inline-flex min-h-11 items-center">Start free</Link>
          </nav>
        } />
      </div>
      <DesktopIntro />
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-10 xl:px-16">
        <PlatformTour />
        <section id="pricing" aria-label="Membership plans" className="scroll-mt-8 border-t border-white/10 py-12 lg:py-20">
          <div id="pricing-spotlight" className="mx-auto max-w-4xl">
            <LandingPricingCards />
          </div>
        </section>
        <footer className="border-t border-white/10 pt-10 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-12">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="max-w-xl">
              <h2 className="text-2xl font-semibold">Built for everyday investors.</h2>
              <p className="mt-3 leading-7 text-slate-300">SigiOS was built for people who thought investing was only for experts. We believe in education, patience and responsible stewardship.</p>
              <Link href="/about" className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-teal-200">Our mission <ArrowRight size={16} /></Link>
            </div>
            <Link href={account} className={primary}>Create free account <ArrowRight size={16} /></Link>
          </div>
          <p className="mt-7 text-xs leading-5 text-slate-400">For education and information only. Not investment advice. Pulse describes market conditions, not future returns.</p>
        </footer>
      </div>
    </div>
  );
}
