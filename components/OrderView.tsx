"use client";

import { use } from "react";
import Link from "next/link";
import { useRequireAuth } from "@/lib/auth-context";
import { useOrder } from "@/lib/use-order";
import { formatINR } from "@/lib/pricing";

export function OrderView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { user, loading: authLoading } = useRequireAuth();
  const state = useOrder(id, user?.id);

  if (authLoading || !user) return <p className="text-neutral-500">Loading…</p>;
  if (state === null) return <p className="text-neutral-500">Loading order…</p>;
  if (state === "error") return <p role="alert" className="text-red-700">Could not load this order. Please try again.</p>;
  if (state === "missing") {
    return (
      <div className="py-16 text-center">
        <h1 className="font-serif text-3xl text-maroon">Order not found</h1>
        <p className="mt-2 text-neutral-600">It may not exist, or it belongs to another account.</p>
        <Link href="/account" className="mt-4 inline-block text-maroon underline">Back to my account</Link>
      </div>
    );
  }

  const { order, items } = state;
  const unpaid = order.status === "pending";
  const num = (v: number | null | undefined) => Number(v ?? 0);
  // Per-line pieces: metal/item value is whatever is left after making, stone and GST.
  const parts = items.map((it) => {
    const q = it.quantity;
    const making = num(it.making_charge) * q, stone = num(it.stone_value) * q, gst = num(it.gst) * q;
    return { making, stone, gst, metal: num(it.line_total) - making - stone - gst };
  });
  const sum = (k: "making" | "stone" | "gst" | "metal") => parts.reduce((n, x) => n + x[k], 0);
  const ship = order.shipping_address;
  const row = "flex justify-between";

  return (
    <div className="mx-auto max-w-2xl">
      <div className={`rounded-xl p-5 text-center ${unpaid ? "bg-amber-50" : "bg-green-50"}`}>
        <p className="text-3xl" aria-hidden>{unpaid ? "…" : "✓"}</p>
        <h1 className={`font-serif text-3xl ${unpaid ? "text-amber-900" : "text-green-900"}`}>
          {unpaid ? "Awaiting payment" : "Order confirmed"}
        </h1>
        <p className="mt-2 text-xs uppercase tracking-wide text-neutral-500">Order ID</p>
        <p className="break-all font-mono text-sm font-semibold" data-testid="order-id">{order.id}</p>
        <p className="mt-1 text-sm text-neutral-600">
          {new Date(order.created_at).toLocaleString("en-IN")} · <span className="capitalize">{order.status}</span>
        </p>
        {order.razorpay_payment_id && (
          <p className="mt-1 text-xs text-neutral-500">Razorpay payment <span className="font-mono">{order.razorpay_payment_id}</span></p>
        )}
      </div>

      <ul className="mt-6 divide-y divide-gold/20 rounded-xl border border-gold/20 bg-white">
        {items.map((it, i) => (
          <li key={it.id} className="p-4 text-sm">
            <div className="flex justify-between gap-3">
              <span className="font-medium">{it.product_name} × {it.quantity}</span>
              <span className="font-semibold">{formatINR(Number(it.line_total))}</span>
            </div>
            <p className="mt-1 text-neutral-500">
              {it.purity} · {it.weight_grams} g{it.ring_size ? ` · Size ${it.ring_size}` : it.size_label ? ` · ${it.size_label}` : ""} · {formatINR(Number(it.unit_price))} each
            </p>
            {it.rate_per_gram !== null && (
              <p className="text-xs text-neutral-500">
                Metal {formatINR(parts[i].metal)} ({formatINR(Number(it.rate_per_gram))}/g × {it.weight_grams} g × {it.quantity})
                {" "}+ making {formatINR(parts[i].making)}{parts[i].stone > 0 ? ` + stone ${formatINR(parts[i].stone)}` : ""} + GST {formatINR(parts[i].gst)}
              </p>
            )}
          </li>
        ))}
      </ul>

      <div className="mt-6 space-y-1 rounded-xl border border-gold/20 bg-white p-4 text-sm">
        <h2 className="mb-1 font-medium">Price breakup</h2>
        <div className={row}><span>Metal value</span><span>{formatINR(sum("metal"))}</span></div>
        <div className={row}><span>Making charges</span><span>{formatINR(sum("making"))}</span></div>
        {sum("stone") > 0 && <div className={row}><span>Stone value</span><span>{formatINR(sum("stone"))}</span></div>}
        <div className={row}><span>GST (3%)</span><span>{formatINR(sum("gst"))}</span></div>
        {order.gift_wrap && <div className={row}><span>Gift wrap</span><span>{formatINR(Number(order.gift_wrap_fee))}</span></div>}
        <div className="flex justify-between border-t border-gold/20 pt-2 text-lg font-semibold">
          <span>{unpaid ? "Amount due" : "Total paid"}</span><span>{formatINR(Number(order.total))}</span>
        </div>
        <p className="pt-1 text-xs text-neutral-500">Prices were locked when you ordered; later rate changes don&apos;t affect them.</p>
        {order.gift_message && <p className="mt-2 italic text-neutral-600">Gift message: “{order.gift_message}”</p>}
      </div>

      {ship && (
        <div className="mt-6 rounded-xl border border-gold/20 bg-white p-4 text-sm">
          <h2 className="mb-1 font-medium">Shipping to</h2>
          <p>{ship.name} · {ship.phone}</p>
          <p className="text-neutral-600">{[ship.line1, ship.line2, ship.city, ship.state].filter(Boolean).join(", ")} – {ship.pincode}</p>
        </div>
      )}

      <div className="mt-6 flex gap-4 text-sm">
        <Link href={`/orders/${order.id}/certificate`} className="text-maroon underline">Purity certificate</Link>
        <Link href="/account" className="text-maroon underline">All my orders</Link>
        <Link href="/#catalog" className="text-maroon underline">Continue shopping</Link>
      </div>
    </div>
  );
}
