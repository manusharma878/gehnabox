import type { MetalRate, Product, RateKey } from "@/lib/database.types";

/**
 * Pricing, shared by the product page, catalog, cart and (mirrored exactly in SQL by)
 * place_order() — see supabase/migration_purity_pricing.sql. Every amount is a whole
 * rupee and is computed with integer arithmetic so JS and Postgres always agree.
 */

// ---------------------------------------------------------------------------
// Rates (metal_rates rows, INR per gram)
// ---------------------------------------------------------------------------

/** Every metal_rates row keyed by its `metal` value. */
export type RateTable = Partial<Record<RateKey, number>>;

export function toRateTable(rates: Pick<MetalRate, "metal" | "rate_per_gram">[]): RateTable {
  const table: RateTable = {};
  for (const r of rates) table[r.metal] = Number(r.rate_per_gram);
  return table;
}

/** Which metal_rates row prices a given purity. */
export const PURITY_RATE_KEY: Record<string, RateKey> = {
  "24K": "gold_24k", "22K": "gold_22k", "20K": "gold_20k", "18K": "gold_18k",
  "999": "silver_999", "925": "silver_925",
};

/** Pill labels on the product page. */
export const PURITY_LABEL: Record<string, string> = {
  "24K": "24K / 999", "22K": "22K / 916", "20K": "20K / 833", "18K": "18K / 750", "999": "999", "925": "925",
};

/** Gold karats are priced as a fraction of 24K; sterling (925) as a fraction of fine silver (999). */
export const GOLD_PURITY_FACTOR = { gold_22k: 0.916, gold_20k: 0.833, gold_18k: 0.75 } as const;
export const SILVER_925_FACTOR = 0.925 / 0.999;
export const GST_RATE = 0.03;

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** The rates that follow from a 24K gold and a 999 silver rate. */
export function deriveRates(gold24k: number, silver999: number): Pick<
  Record<RateKey, number>, "gold_24k" | "gold_22k" | "gold_20k" | "gold_18k" | "silver_999" | "silver_925"
> {
  return {
    gold_24k: round2(gold24k),
    gold_22k: round2(gold24k * GOLD_PURITY_FACTOR.gold_22k),
    gold_20k: round2(gold24k * GOLD_PURITY_FACTOR.gold_20k),
    gold_18k: round2(gold24k * GOLD_PURITY_FACTOR.gold_18k),
    silver_999: round2(silver999),
    silver_925: round2(silver999 * SILVER_925_FACTOR),
  };
}

// ---------------------------------------------------------------------------
// Price breakup
// ---------------------------------------------------------------------------

export interface PriceInput {
  net_weight_grams: number;
  selected_purity: string; // '22K' | '20K' | '18K' | '24K' | '999' | '925'
  making_charge_per_gram: number;
  stone_value: number;
}

export interface PriceBreakdown {
  metalValue: number;
  makingCharges: number;
  stoneValue: number;
  subtotal: number;
  gst: number; // 3% of subtotal
  total: number;
}

/** round(n / d), halves up, for non-negative integers (matches Postgres round() on numerics). */
const roundDiv = (n: number, d: number) => Math.floor((2 * n + d) / (2 * d));
/** Exact conversion of a decimal with at most `scale` fractional digits to an integer. */
const scaled = (x: number, scale: number) => Math.round(x * scale);

function assemble(metalValue: number, makingCharges: number, stoneValue: number): PriceBreakdown {
  const subtotal = metalValue + makingCharges + stoneValue;
  const gst = roundDiv(subtotal * 3, 100);
  return { metalValue, makingCharges, stoneValue, subtotal, gst, total: subtotal + gst };
}

function metalValueOf(weightGrams: number, ratePerGram: number) {
  return roundDiv(scaled(weightGrams, 1000) * scaled(ratePerGram, 100), 1000 * 100);
}

/**
 * Itemised price for a gold/silver piece:
 *   metalValue    = net weight × rate of the selected purity
 *   makingCharges = net weight × making charge per gram
 *   subtotal      = metalValue + makingCharges + stoneValue
 *   gst           = 3% of subtotal,   total = subtotal + gst
 * Throws on bad input rather than pricing wrongly.
 */
export function computePriceBreakdown(input: PriceInput, rates: RateTable): PriceBreakdown {
  const { net_weight_grams: w, making_charge_per_gram: mc, stone_value: stone } = input;
  if (![w, mc, stone].every(Number.isFinite) || w <= 0 || mc < 0 || stone < 0) {
    throw new Error("Invalid price input");
  }
  const key = PURITY_RATE_KEY[input.selected_purity];
  if (!key) throw new Error(`Unknown purity "${input.selected_purity}"`);
  const rate = rates[key];
  if (rate == null || !(rate > 0)) throw new Error(`No rate configured for ${key}`);

  return assemble(
    metalValueOf(w, rate),
    roundDiv(scaled(w, 1000) * scaled(mc, 100), 1000 * 100),
    roundDiv(scaled(stone, 100), 100),
  );
}

// ---------------------------------------------------------------------------
// Product-level helpers (purity + size aware)
// ---------------------------------------------------------------------------

/** Purity code a product is listed at ('22K', '925', …); null for fashion jewellery. */
export function defaultPurity(p: Pick<Product, "metal" | "purity" | "default_purity">): string | null {
  if (p.metal === "fashion") return null;
  if (p.default_purity) return p.default_purity;
  return p.metal === "gold" ? p.purity : p.purity.slice(0, 3); // legacy: '22K' / '925 Sterling'
}

/** Purities a shopper can choose. Legacy products only have their own. */
export function allowedPurities(p: Pick<Product, "metal" | "purity" | "default_purity" | "allowed_purities">): string[] {
  const def = defaultPurity(p);
  if (!def) return [];
  return p.allowed_purities?.length ? p.allowed_purities : [def];
}

/**
 * Net weight at the chosen size (mirrors scaled_weight() in SQL):
 * ring sizes ±2% per size step, lengths ('18 in') proportional, bangles ('2.6') by diameter (inches + soot/8).
 */
export function scaledWeight(net: number, base: string | null | undefined, chosen: string | null | undefined): number {
  const netMg = scaled(net, 1000);
  if (!base || !chosen || base === chosen) return netMg / 1000;
  let num: number, den: number;
  const len = /^(\d+) in$/, bangle = /^(\d+)\.(\d+)$/, ring = /^\d+$/;
  if (len.test(base) && len.test(chosen)) {
    num = Number(len.exec(chosen)![1]); den = Number(len.exec(base)![1]);
  } else if (bangle.test(base) && bangle.test(chosen)) {
    const [, a, s] = bangle.exec(chosen)!, [, a0, s0] = bangle.exec(base)!;
    num = Number(a) * 8 + Number(s); den = Number(a0) * 8 + Number(s0);
  } else if (ring.test(base) && ring.test(chosen)) {
    num = Math.max(50, 100 + 2 * (Number(chosen) - Number(base))); den = 100;
  } else {
    return netMg / 1000;
  }
  return roundDiv(netMg * num, den) / 1000;
}

export interface Selection {
  /** Purity code; defaults to the product's own. */
  purity?: string | null;
  /** Ring size number or chain length / bangle size label; defaults to the product's base size. */
  size?: string | null;
}

export interface ProductPrice extends PriceBreakdown {
  purity: string | null;
  /** Weight in grams at the selected size. */
  weight: number;
  /** INR per gram at the selected purity; null for fixed-price fashion items. */
  rate: number | null;
  /** Fashion items: a fixed, tax-inclusive price with no breakup. */
  fixed: boolean;
}

/** Price (and breakup) of a product for a purity/size selection. Throws if a rate is missing. */
export function computeProductPrice(p: Product, sel: Selection, rates: RateTable): ProductPrice {
  if (p.metal === "fashion") {
    if (p.fixed_price == null) throw new Error("Fashion product is missing fixed_price");
    const total = Math.round(Number(p.fixed_price));
    return { metalValue: 0, makingCharges: 0, stoneValue: 0, subtotal: total, gst: 0, total,
      purity: null, weight: Number(p.weight_grams), rate: null, fixed: true };
  }
  const def = defaultPurity(p)!;
  const purity = sel.purity ?? def;
  if (!allowedPurities(p).includes(purity)) throw new Error(`Purity ${purity} is not available for ${p.name}`);

  const key = PURITY_RATE_KEY[purity];
  // Legacy storefront rows ('gold' / 'silver') cover a product's own purity if karat rows aren't there yet.
  const rate = (key && rates[key]) ?? (purity === def ? rates[p.metal as "gold" | "silver"] : undefined);
  if (rate == null || !(rate > 0)) throw new Error(`No rate configured for ${p.metal} ${purity}`);

  const weight = scaledWeight(Number(p.net_weight_grams ?? p.weight_grams), p.base_size, sel.size ?? p.base_size);
  const metalValue = metalValueOf(weight, rate);
  const hasPerGram = p.making_charge_per_gram != null;
  const makingCharges = hasPerGram
    ? roundDiv(scaled(weight, 1000) * scaled(Number(p.making_charge_per_gram), 100), 1000 * 100)
    : Math.round(Number(p.making_charge)); // legacy flat making charge
  const stoneValue = hasPerGram ? roundDiv(scaled(Number(p.stone_value ?? 0), 100), 100) : 0;
  return { ...assemble(metalValue, makingCharges, stoneValue), purity, weight, rate, fixed: false };
}

export const formatINR = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
