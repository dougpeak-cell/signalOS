import type { AnalystRating } from "@/lib/experts/researchAlignment";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function money(value: number | null): string {
  return value == null ? "Unavailable" : dollars.format(value);
}

export default function WallStreetAnalystSummary({ rating }: { rating: AnalystRating }): React.JSX.Element {
  return (
    <>
      <p className="text-lg font-semibold text-white">{rating.consensus}</p>
      <p>{rating.buy} buy / {rating.hold} hold / {rating.sell} sell ratings (strong ratings included).</p>
      <p>Target consensus: {money(rating.targetConsensus)}<br />
        Low / high: {money(rating.targetLow)} / {money(rating.targetHigh)}</p>
    </>
  );
}
