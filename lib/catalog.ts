import { getSupabase } from "@/lib/supabase/client";
import { toRateMap, type RateMap } from "@/lib/pricing";
import type { Category, Metal, Occasion, Product, RingSize } from "@/lib/database.types";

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

export interface CatalogFilters {
  category?: string;
  metal?: string;
  occasion?: string;
  q?: string;
}

export async function getRates(): Promise<RateMap> {
  const { data, error } = await getSupabase().from("metal_rates").select("*");
  if (error) throw new Error(`Could not load metal rates: ${error.message}`);
  return toRateMap(data);
}

export async function getProducts(f: CatalogFilters): Promise<Product[]> {
  let query = getSupabase().from("products").select("*").eq("is_active", true);
  if (CATEGORIES.some((c) => c.value === f.category)) query = query.eq("category", f.category as Category);
  if (METALS.includes(f.metal as Metal)) query = query.eq("metal", f.metal as Metal);
  if (OCCASIONS.includes(f.occasion as Occasion)) query = query.eq("occasion", f.occasion as Occasion);
  const q = f.q?.trim().slice(0, 60).replace(/[%_\\]/g, "");
  if (q) query = query.ilike("name", `%${q}%`);
  const { data, error } = await query.order("category").order("name");
  if (error) throw new Error(`Could not load products: ${error.message}`);
  return data;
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
