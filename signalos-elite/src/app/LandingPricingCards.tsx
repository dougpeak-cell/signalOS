"use client";

import Link from "next/link";
import { useState } from "react";
import { getSigiAnnualSavingsPercent, getSigiPriceAmount, type BillingInterval } from "@/lib/billing/pricing";
import { MEMBERSHIP_SIGNUPS_PAUSED } from "@/lib/billing/membershipAvailability";

export default function LandingPricingCards(): React.JSX.Element {
  const [billingInterval, setBillingInterval] = useState<BillingInterval>("monthly");
  const smartPrice = getSigiPriceAmount("smart", billingInterval);
  const smartSavings = getSigiAnnualSavingsPercent("smart");
  const proPrice = getSigiPriceAmount("pro", billingInterval);
  const proSavings = getSigiAnnualSavingsPercent("pro");
  const suffix = billingInterval === "annual" ? "/yr" : "/mo";

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="text-center sm:col-span-2">
        <div className="text-sm font-semibold uppercase tracking-[0.24em] text-teal-200/70">
          Choose Your Access
        </div>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight text-white sm:text-4xl">{MEMBERSHIP_SIGNUPS_PAUSED ? "Membership sign-ups paused" : "Start free. Upgrade when you're ready."}</h2>
        <p className="mt-2 text-sm leading-6 text-white/60">
          {MEMBERSHIP_SIGNUPS_PAUSED ? "You can still explore free features. New paid memberships are temporarily unavailable." : "A free account includes Quick View for your watchlist and portfolio. No card required."}
        </p>
      </div>

      <div className="flex items-center justify-center sm:col-span-2">
        <div className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/25 p-1">
          <button
            type="button"
            onClick={() => setBillingInterval("monthly")}
            aria-pressed={billingInterval === "monthly"}
            className={[
              "min-h-11 rounded-full px-2 text-xs font-semibold transition sm:px-4",
              billingInterval === "monthly" ? "bg-teal-300/16 text-teal-100" : "text-white/56 hover:text-white/78",
            ].join(" ")}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setBillingInterval("annual")}
            aria-pressed={billingInterval === "annual"}
            className={[
              "flex min-h-11 items-center gap-2 rounded-full px-2 text-xs font-semibold transition sm:px-4",
              billingInterval === "annual" ? "bg-teal-300/16 text-teal-100" : "text-white/56 hover:text-white/78",
            ].join(" ")}
          >
            Annual
            <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-bold normal-case tracking-normal text-emerald-200">
              Save up to {Math.max(smartSavings, proSavings)}%
            </span>
          </button>
        </div>
      </div>

      <Pricing
        name="Smart"
        amount={`$${smartPrice.toFixed(2)}`}
        priceSuffix={suffix}
        savingsLabel={billingInterval === "annual" ? `Save ${smartSavings}%` : undefined}
        headline="Follow your holdings"
        badge="Personal research"
        href={`/auth/upgrade?plan=smart&interval=${billingInterval}`}
        items={[
          "Ask Sigi market questions",
          "Open Watchlist and Portfolio",
          "Review your holdings with Portfolio Read",
        ]}
      />
      <Pricing
        name="Pro"
        amount={`$${proPrice.toFixed(2)}`}
        priceSuffix={suffix}
        savingsLabel={billingInterval === "annual" ? `Save ${proSavings}%` : undefined}
        headline="Research the market"
        badge="Full research access"
        href={`/auth/upgrade?plan=pro&interval=${billingInterval}`}
        items={[
          "Analyst and earnings intelligence",
          "Full Screener and trading workspace",
          "Crypto markets and watchlists",
        ]}
      />
    </div>
  );
}

function Pricing({
  name,
  amount,
  priceSuffix,
  savingsLabel,
  headline,
  badge,
  href,
  items,
}: {
  name: string;
  amount: string;
  priceSuffix?: string;
  savingsLabel?: string;
  headline: string;
  badge: string;
  href: string;
  items: string[];
}) {
  return (
    <div className="flex min-w-0 flex-col rounded-3xl border border-white/10 bg-[#08131b] p-5 text-white sm:p-6">
      <div className="self-start rounded-full border border-teal-300/20 bg-teal-300/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-teal-100">
        {badge}
      </div>
      <div className="mt-3 text-sm font-semibold uppercase tracking-[0.22em] text-teal-200/78 sm:text-base">
        {name}
      </div>

      <div className="mt-3 flex flex-wrap items-end gap-1.5 text-white">
        <div className="text-4xl font-bold leading-none lg:text-5xl">{amount}</div>
        {priceSuffix ? (
          <div className="pb-1 text-sm font-semibold text-white/55 sm:text-base">
            {priceSuffix}
          </div>
        ) : null}
        {savingsLabel ? (
          <div className="mb-1 ml-1 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
            {savingsLabel}
          </div>
        ) : null}
      </div>

      <div className="mt-5 text-xl font-semibold leading-tight text-white">
        {headline}
      </div>

      <div className="mt-4 flex-1 space-y-3 text-sm leading-6 text-white/82">
        {items.map((item) => (
          <div key={item}>✓ {item}</div>
        ))}
      </div>

      {MEMBERSHIP_SIGNUPS_PAUSED ? <button type="button" disabled className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-full border border-white/12 px-4 text-base font-semibold text-white/48">Sign-ups paused</button> : <Link
        href={href}
        className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-full border border-white/12 px-4 text-base font-semibold text-white/92 transition hover:border-teal-300/35 hover:bg-teal-300/10 hover:text-white"
      >
        Choose {name}
      </Link>}
      <p className="mt-3 text-center text-xs text-white/48">{MEMBERSHIP_SIGNUPS_PAUSED ? "New subscriptions and trials are temporarily unavailable." : "7-day free trial · No charge until trial ends · Cancel anytime"}</p>
    </div>
  );
}
