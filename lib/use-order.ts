"use client";

import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import type { Order, OrderItem } from "@/lib/database.types";

export type OrderState = { order: Order; items: OrderItem[] } | "missing" | "error" | null;

/** Loads one order + items. Row Level Security returns nothing for someone else's order. */
export function useOrder(id: string, userId: string | undefined): OrderState {
  const [state, setState] = useState<OrderState>(null);
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      const supabase = getSupabase();
      const [o, i] = await Promise.all([
        supabase.from("orders").select("*").eq("id", id).maybeSingle(),
        supabase.from("order_items").select("*").eq("order_id", id).order("product_name"),
      ]);
      if (cancelled) return;
      if (o.error || i.error) setState("error");
      else if (!o.data) setState("missing");
      else setState({ order: o.data, items: i.data });
    })();
    return () => { cancelled = true; };
  }, [id, userId]);
  return state;
}
