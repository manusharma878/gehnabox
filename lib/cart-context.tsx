"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { PURITY_LABEL, computeProductPrice, toRateTable, type ProductPrice, type RateTable } from "@/lib/pricing";
import { productImage } from "@/lib/catalog";
import type { CartItem, Product, RingSize } from "@/lib/database.types";

export interface CartLine {
  id: string;
  product: Product;
  /** Convenience fields mirroring what the cart stores: product_id, name, image_url, selected_purity, selected_size, quantity. */
  productId: string;
  name: string;
  imageUrl: string;
  selectedPurity: string | null;
  selectedSize: string | null;
  size: RingSize | null;
  quantity: number;
  /** Chosen purity code (null for fashion) and a display label like "22K / 916". */
  purity: string | null;
  purityLabel: string;
  /** Chain length / bangle size label (non-rings). */
  sizeLabel: string | null;
  breakup: ProductPrice;
  unitPrice: number;
  lineTotal: number;
}

interface CartState {
  lines: CartLine[];
  count: number;
  subtotal: number;
  loading: boolean;
  /** Returns an error message, or null on success. */
  addItem: (product: Product, ringSizeId: string | null, opts?: AddOptions) => Promise<string | null>;
  setQuantity: (lineId: string, quantity: number) => Promise<string | null>;
  removeItem: (lineId: string) => Promise<void>;
  /** Re-read the cart from the database (e.g. after checkout). */
  refresh: () => Promise<void>;
}

/** purity / sizeLabel are null when the shopper kept the product defaults. */
export interface AddOptions { purity?: string | null; sizeLabel?: string | null }

const CartContext = createContext<CartState | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [items, setItems] = useState<CartItem[]>([]);
  const [products, setProducts] = useState<Record<string, Product>>({});
  const [sizes, setSizes] = useState<Record<string, RingSize>>({});
  const [rates, setRates] = useState<RateTable>({});
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    if (!userId) {
      setItems([]);
      return;
    }
    const supabase = getSupabase();
    const [cart, rateRows] = await Promise.all([
      supabase.from("cart_items").select("*").eq("user_id", userId).order("created_at"),
      supabase.from("metal_rates").select("*"),
    ]);
    const rows = cart.data ?? [];
    const productIds = [...new Set(rows.map((r) => r.product_id))];
    const sizeIds = rows.map((r) => r.ring_size_id).filter((s): s is string => !!s);
    const [p, s] = await Promise.all([
      productIds.length ? supabase.from("products").select("*").in("id", productIds) : { data: [] as Product[] },
      sizeIds.length ? supabase.from("ring_sizes").select("*").in("id", sizeIds) : { data: [] as RingSize[] },
    ]);
    setProducts(Object.fromEntries((p.data ?? []).map((x) => [x.id, x])));
    setSizes(Object.fromEntries((s.data ?? []).map((x) => [x.id, x])));
    setRates(toRateTable(rateRows.data ?? []));
    setItems(rows);
  }, [userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    reload().finally(() => setLoading(false));
  }, [reload]);

  const lines = useMemo<CartLine[]>(
    () =>
      items.flatMap((it) => {
        const product = products[it.product_id];
        if (!product) return [];
        const size = it.ring_size_id ? sizes[it.ring_size_id] ?? null : null;
        let breakup: ProductPrice;
        try {
          breakup = computeProductPrice(product, { purity: it.purity, size: size ? String(size.size) : it.size_label }, rates);
        } catch {
          return []; // cannot be priced right now (e.g. a rate is missing); checkout would refuse it too
        }
        const sizeLabel = size ? null : it.size_label ?? product.base_size ?? null;
        return [{
          id: it.id, product, size, quantity: it.quantity,
          productId: product.id, name: product.name, imageUrl: productImage(product),
          selectedPurity: breakup.purity,
          selectedSize: size ? String(size.size) : product.sizes?.length ? sizeLabel : null,
          purity: breakup.purity,
          purityLabel: breakup.purity ? PURITY_LABEL[breakup.purity] ?? breakup.purity : product.purity,
          sizeLabel,
          breakup, unitPrice: breakup.total, lineTotal: breakup.total * it.quantity,
        }];
      }),
    [items, products, sizes, rates],
  );

  const addItem: CartState["addItem"] = async (product, ringSizeId, opts = {}) => {
    if (!userId) return "Please sign in to add items to your cart.";
    // Rule 3 (client side; the database trigger enforces it too).
    if (product.category === "ring" && !ringSizeId) return "Please select a ring size.";
    const purity = opts.purity ?? null;
    const sizeLabel = opts.sizeLabel ?? null;
    const existing = items.find((i) =>
      i.product_id === product.id && i.ring_size_id === ringSizeId &&
      (i.purity ?? null) === purity && (i.size_label ?? null) === sizeLabel);
    const supabase = getSupabase();
    if (existing) {
      if (product.category !== "ring" && existing.quantity + 1 > product.stock) return "No more stock available.";
      const { error } = await supabase.from("cart_items").update({ quantity: existing.quantity + 1 }).eq("id", existing.id);
      if (error) return error.message;
    } else {
      if (product.category !== "ring" && product.stock <= 0) return "This item is out of stock.";
      const { error } = await supabase.from("cart_items").insert({
        user_id: userId, product_id: product.id, ring_size_id: ringSizeId, quantity: 1,
        // Only sent when non-default, so carts of default items work even before the pricing migration is applied.
        ...(purity ? { purity } : {}), ...(sizeLabel ? { size_label: sizeLabel } : {}),
      });
      if (error) return error.message;
    }
    await reload();
    return null;
  };

  const setQuantity: CartState["setQuantity"] = async (lineId, quantity) => {
    if (quantity < 1) return null;
    const line = lines.find((l) => l.id === lineId);
    const max = line?.size ? line.size.stock : line?.product.stock;
    if (max !== undefined && quantity > max) return `Only ${max} available.`;
    const { error } = await getSupabase().from("cart_items").update({ quantity }).eq("id", lineId);
    if (error) return error.message;
    await reload();
    return null;
  };

  const removeItem: CartState["removeItem"] = async (lineId) => {
    await getSupabase().from("cart_items").delete().eq("id", lineId);
    await reload();
  };

  const value: CartState = {
    lines,
    count: lines.reduce((n, l) => n + l.quantity, 0),
    subtotal: lines.reduce((n, l) => n + l.lineTotal, 0),
    loading,
    addItem, setQuantity, removeItem, refresh: reload,
  };
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
