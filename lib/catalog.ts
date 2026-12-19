import { cache } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { PRODUCT_ART } from "@/lib/product-art";
import { artKind } from "@/lib/product-art-svg";
import { allowedPurities, computeProductPrice, toRateTable, type RateTable } from "@/lib/pricing";
import type { Category, Metal, Occasion, Product, RingSize } from "@/lib/database.types";

// ---------------------------------------------------------------- vocabulary --
/** Display categories, in the order they are offered. New products carry `shop_category`; older ones map from the legacy enum. */
export const CATEGORY_ORDER = [
  "Rings", "Earrings", "Chains", "Necklaces", "Bangles", "Pendants",
  "Mangalsutra", "Anklets", "Coins", "Bracelets", "Sets",
] as const;

const LEGACY_CATEGORY: Record<Category, string> = {
  ring: "Rings", earring: "Earrings", necklace: "Necklaces", bangle: "Bangles", bracelet: "Bracelets", set: "Sets",
};
export const categoryOf = (p: Pick<Product, "shop_category" | "category">): string =>
  p.shop_category ?? LEGACY_CATEGORY[p.category];

/** Database category enum values (used by the admin product form). */
export const CATEGORIES: { value: Category; label: string }[] = [
  { value: "ring", label: "Rings" },
  { value: "necklace", label: "Necklaces" },
  { value: "earring", label: "Earrings" },
  { value: "bangle", label: "Bangles" },
  { value: "bracelet", label: "Bracelets" },
  { value: "set", label: "Sets" },
];
export const METALS: Metal[] = ["gold", "silver", "fashion"];
export const OCCASIONS: Occasion[] = ["daily", "party", "wedding"];
export const PURITIES = ["22K", "20K", "18K", "999", "925"] as const;
export const SORTS = [
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
] as const;

/** Category tile / fallback pictures: the artwork of a representative product in that category (always local, never broken). */
export const CATEGORY_IMAGE: Record<string, string> = {
  Rings: "/jewellery/gold-ruby-cocktail-ring.svg",
  Earrings: "/jewellery/gold-temple-jhumka-earrings.svg",
  Chains: "/jewellery/gold-rope-chain-20in.svg",
  Necklaces: "/jewellery/gold-temple-necklace.svg",
  Bangles: "/jewellery/gold-filigree-bangles-pair.svg",
  Pendants: "/jewellery/gold-leaf-pendant.svg",
  Mangalsutra: "/jewellery/gold-traditional-mangalsutra.svg",
  Anklets: "/jewellery/silver-payal-anklets-pair.svg",
  Coins: "/jewellery/silver-lakshmi-ganesh-coin-50g.svg",
  Bracelets: "/jewellery/gold-tennis-bracelet.svg",
  Sets: "/jewellery/gold-bridal-necklace-set.svg",
};

/**
 * Every product gets its OWN picture, so no two cards ever share one:
 *  1. seeded products -> public/jewellery/<slug>.svg (scripts/generate-art.mjs)
 *  2. a photo someone uploaded for the product (anything that isn't a flat placeholder or a seed stock URL)
 *  3. otherwise a drawing generated from the product's slug, metal and type (/jewellery-art/...).
 */
export const productImage = (p: Pick<Product, "slug" | "name" | "metal" | "image" | "shop_category" | "category">): string => {
  if (PRODUCT_ART.has(p.slug)) return `/jewellery/${p.slug}.svg`;
  const custom = p.image && !p.image.startsWith("/placeholders/") && !/images\.unsplash\.com/.test(p.image);
  if (custom) return p.image;
  const kind = artKind(`${p.slug} ${p.name} ${categoryOf(p)}`);
  return `/jewellery-art/${p.metal}/${kind}/${p.slug.toLowerCase().replace(/[^a-z0-9-]/g, "-")}.svg`;
};

export const FALLBACK_IMAGE: Record<Category, string> = {
  ring: "/placeholders/ring.svg", earring: "/placeholders/earring.svg", necklace: "/placeholders/necklace.svg",
  bangle: "/placeholders/bangle.svg", bracelet: "/placeholders/bracelet.svg", set: "/placeholders/set.svg",
};

export interface CatalogFilters {
  category?: string;
  metal?: string;
  purity?: string;
  occasion?: string;
  sort?: string;
  q?: string;
}

export interface CatalogItem {
  product: Product;
  /** Grand total (incl. 3% GST) at `purity`. */
  price: number;
  /** Purity the price refers to; null for fashion jewellery. */
  purity: string | null;
}

// --------------------------------------------------------------------- data --
export async function getRates(): Promise<RateTable> {
  const { data, error } = await getSupabase().from("metal_rates").select("*");
  if (error) throw new Error(`Could not load metal rates: ${error.message}`);
  return toRateTable(data);
}

/** One fetch of the active catalogue + rates per request, shared by every section of a page. */
const loadAll = cache(async () => {
  const [{ data, error }, rates] = await Promise.all([
    getSupabase().from("products").select("*").eq("is_active", true).order("name"),
    getRates(),
  ]);
  if (error) throw new Error(`Could not load products: ${error.message}`);
  return { products: data, rates };
});

function priced(products: Product[], rates: RateTable, purity?: string | null): CatalogItem[] {
  const items: CatalogItem[] = [];
  for (const product of products) {
    try {
      const p = computeProductPrice(product, { purity }, rates);
      items.push({ product, price: p.total, purity: p.purity });
    } catch (e) {
      // A product that cannot be priced (e.g. missing rate) is left out rather than breaking the page.
      console.error(`Skipping ${product.slug}:`, e instanceof Error ? e.message : e);
    }
  }
  return items;
}

export async function getCatalog(f: CatalogFilters) {
  const { products, rates } = await loadAll();

  const categories = CATEGORY_ORDER
    .map((name) => ({ name, count: products.filter((p) => categoryOf(p) === name).length }))
    .filter((c) => c.count > 0);

  const purity = (PURITIES as readonly string[]).includes(f.purity ?? "") ? f.purity! : undefined;
  const q = f.q?.trim().slice(0, 60).toLowerCase();
  const matches = products.filter((p) =>
    (!f.category || categoryOf(p) === f.category) &&
    (!METALS.includes(f.metal as Metal) || p.metal === f.metal) &&
    (!OCCASIONS.includes(f.occasion as Occasion) || p.occasion === f.occasion) &&
    (!purity || allowedPurities(p).includes(purity)) &&
    (!q || p.name.toLowerCase().includes(q)),
  );

  const items = priced(matches, rates, purity);
  if (f.sort === "price_asc") items.sort((a, b) => a.price - b.price);
  else if (f.sort === "price_desc") items.sort((a, b) => b.price - a.price);
  return { items, rates, categories };
}

/** Featured pieces for the homepage (falls back to a gold-first selection until products are flagged). */
export async function getFeatured(limit = 8): Promise<CatalogItem[]> {
  const { products, rates } = await loadAll();
  const flagged = products.filter((p) => p.is_featured);
  const pool = flagged.length ? flagged : products.filter((p) => p.metal === "gold");
  return priced(pool, rates).slice(0, limit);
}

export async function getCategories() {
  const { products } = await loadAll();
  return CATEGORY_ORDER
    .map((name) => ({ name, count: products.filter((p) => categoryOf(p) === name).length }))
    .filter((c) => c.count > 0);
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  const { data, error } = await getSupabase()
    .from("products").select("*").eq("slug", slug).eq("is_active", true).maybeSingle();
  if (error) throw new Error(`Could not load product: ${error.message}`);
  return data;
}

export async function getRingSizes(productId: string): Promise<RingSize[]> {
  const { data, error } = await getSupabase()
    .from("ring_sizes").select("*").eq("product_id", productId).order("size");
  if (error) throw new Error(`Could not load ring sizes: ${error.message}`);
  return data;
}
