import type { MetalRate, PricedMetal, Product } from "@/lib/database.types";

export type RateMap = Record<PricedMetal, number>;

export function toRateMap(rates: Pick<MetalRate, "metal" | "rate_per_gram">[]): RateMap {
  const map = {} as RateMap;
  for (const r of rates) map[r.metal] = Number(r.rate_per_gram);
  return map;
}

/**
 * Rule 1: gold/silver = weight * current rate per gram + making charge;
 * fashion = fixed price. Rounded to whole paise-free rupees.
 */
export function computeUnitPrice(
  p: Pick<Product, "metal" | "weight_grams" | "making_charge" | "fixed_price">,
  rates: RateMap,
): number {
  if (p.metal === "fashion") {
    if (p.fixed_price == null) throw new Error("Fashion product is missing fixed_price");
    return Math.round(Number(p.fixed_price));
  }
  const rate = rates[p.metal];
  if (rate == null) throw new Error(`No rate configured for ${p.metal}`);
  return Math.round(Number(p.weight_grams) * rate + Number(p.making_charge));
}

export const formatINR = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
