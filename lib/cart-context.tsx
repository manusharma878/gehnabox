"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { computeUnitPrice, toRateMap, type RateMap } from "@/lib/pricing";
import type { CartItem, Product, RingSize } from "@/lib/database.types";

export interface CartLine {
  id: string;
  product: Product;
  size: RingSize | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

interface CartState {
  lines: CartLine[];
  count: number;
  subtotal: number;
  loading: boolean;
  /** Returns an error message, or null on success. */
  addItem: (product: Product, ringSizeId: string | null) => Promise<string | null>;
  setQuantity: (lineId: string, quantity: number) => Promise<string | null>;
  removeItem: (lineId: string) => Promise<void>;
  /** Re-read the cart from the database (e.g. after checkout). */
  refresh: () => Promise<void>;
}

const CartContext = createContext<CartState | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [items, setItems] = useState<CartItem[]>([]);
  const [products, setProducts] = useState<Record<string, Product>>({});
  const [sizes, setSizes] = useState<Record<string, RingSize>>({});
  const [rates, setRates] = useState<RateMap>({} as RateMap);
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
    setRates(toRateMap(rateRows.data ?? []));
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
        const unitPrice = computeUnitPrice(product, rates);
        return [{
          id: it.id, product, size: it.ring_size_id ? sizes[it.ring_size_id] ?? null : null,
          quantity: it.quantity, unitPrice, lineTotal: unitPrice * it.quantity,
        }];
      }),
    [items, products, sizes, rates],
  );

  const addItem: CartState["addItem"] = async (product, ringSizeId) => {
    if (!userId) return "Please sign in to add items to your cart.";
    // Rule 3 (client side; the database trigger enforces it too).
    if (product.category === "ring" && !ringSizeId) return "Please select a ring size.";
    const existing = items.find((i) => i.product_id === product.id && i.ring_size_id === ringSizeId);
    const supabase = getSupabase();
    if (existing) {
      if (product.category !== "ring" && existing.quantity + 1 > product.stock) return "No more stock available.";
      const { error } = await supabase.from("cart_items").update({ quantity: existing.quantity + 1 }).eq("id", existing.id);
      if (error) return error.message;
    } else {
      if (product.category !== "ring" && product.stock <= 0) return "This item is out of stock.";
      const { error } = await supabase.from("cart_items").insert({
        user_id: userId, product_id: product.id, ring_size_id: ringSizeId, quantity: 1,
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
