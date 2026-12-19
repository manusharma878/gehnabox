"use client";

import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { formatINR } from "@/lib/pricing";
import type { Order, OrderItem, OrderStatus, Profile } from "@/lib/database.types";

const STATUSES: OrderStatus[] = ["paid", "placed", "shipped", "delivered", "cancelled"];

export function OrdersAdmin() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [items, setItems] = useState<Record<string, OrderItem[]>>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const supabase = getSupabase();
    const [o, i] = await Promise.all([
      supabase.from("orders").select("*").neq("status", "pending").order("created_at", { ascending: false }),
      supabase.from("order_items").select("*"),
    ]);
    if (o.error || i.error) return setError((o.error ?? i.error)!.message);
    const userIds = [...new Set(o.data.map((x) => x.user_id))];
    const p = userIds.length ? await supabase.from("profiles").select("*").in("id", userIds) : { data: [] as Profile[] };
    const grouped: Record<string, OrderItem[]> = {};
    for (const it of i.data) (grouped[it.order_id] ??= []).push(it);
    setItems(grouped);
    setNames(Object.fromEntries((p.data ?? []).map((x) => [x.id, x.full_name || "Customer"])));
    setOrders(o.data);
  }
  // Initial fetch on mount; load() sets state once the request resolves.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, []);

  async function setStatus(id: string, status: OrderStatus) {
    setError(null);
    const { error } = await getSupabase().from("orders").update({ status }).eq("id", id);
    if (error) setError(error.message);
    await load();
  }

  if (!orders && !error) return <p className="text-neutral-500">Loading orders…</p>;
  return (
    <div>
      {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
      {orders?.length === 0 && <p className="text-neutral-500">No orders have been placed yet.</p>}
      <ul className="space-y-3">
        {orders?.map((o) => (
          <li key={o.id} className="rounded-xl border border-gold/20 bg-white">
            <div className="flex flex-wrap items-center gap-3 p-4 text-sm">
              <button onClick={() => setOpen(open === o.id ? null : o.id)} className="text-left font-medium hover:text-maroon">
                #{o.id.slice(0, 8).toUpperCase()}
              </button>
              <span className="text-neutral-500">{names[o.user_id] ?? "Customer"} · {new Date(o.created_at).toLocaleString("en-IN")}</span>
              <span className="ml-auto font-semibold">{formatINR(Number(o.total))}</span>
              <select
                aria-label={`Status of order ${o.id.slice(0, 8)}`} value={o.status}
                onChange={(e) => setStatus(o.id, e.target.value as OrderStatus)}
                className="rounded-lg border border-gold/40 bg-white px-2 py-1 capitalize"
              >
                {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            {open === o.id && (
              <ul className="space-y-1 border-t border-gold/20 p-4 text-sm text-neutral-600">
                {(items[o.id] ?? []).map((it) => (
                  <li key={it.id} className="flex justify-between gap-3">
                    <span>{it.product_name}{it.ring_size ? ` (size ${it.ring_size})` : ""} × {it.quantity}</span>
                    <span>{formatINR(Number(it.line_total))}</span>
                  </li>
                ))}
                {o.gift_wrap && <li className="italic">Gift wrap{o.gift_message ? `: “${o.gift_message}”` : ""}</li>}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
