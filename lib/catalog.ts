import { cache } from "react";
import { getSupabase } from "@/lib/supabase/client";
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

/** Photos for category tiles (also used as the fallback image set). */
const unsplash = (id: string) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=600&q=75`;
export const CATEGORY_IMAGE: Record<string, string> = {
  Rings: unsplash("1603561591411-07134e71a2a9"),
  Earrings: unsplash("1601121141461-9d6647bca1ed"),
  Chains: unsplash("1602173574767-37ac01994b2a"),
  Necklaces: unsplash("1515562141207-7a88fb7ce338"),
  Bangles: unsplash("1611591437281-460bfbe1220a"),
  Pendants: unsplash("1620656798579-1984d9e87df7"),
  Mangalsutra: unsplash("1599643478518-a784e5dc4c8f"),
  Anklets: unsplash("1619119069152-a2b331eb392a"),
  Coins: unsplash("1506630448388-4e683c67ddb0"),
  Bracelets: unsplash("1596944924616-7b38e7cfac36"),
  Sets: unsplash("1535632066927-ab7c9ab60908"),
};

/** Product photo; older products that only have a flat placeholder icon show their category photo instead. */
export const productImage = (p: Pick<Product, "image" | "shop_category" | "category">): string =>
  p.image.startsWith("/placeholders/") ? CATEGORY_IMAGE[categoryOf(p)] ?? p.image : p.image;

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
