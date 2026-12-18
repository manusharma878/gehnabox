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
  return (
    <div className="mx-auto max-w-2xl">
      <div className="rounded-xl bg-green-50 p-5 text-center">
        <p className="text-3xl">✓</p>
        <h1 className="font-serif text-3xl text-green-900">Order confirmed</h1>
        <p className="mt-1 text-sm text-green-900/80">
          Order #{order.id.slice(0, 8).toUpperCase()} · {new Date(order.created_at).toLocaleString("en-IN")} · <span className="capitalize">{order.status}</span>
        </p>
      </div>

      <ul className="mt-6 divide-y divide-gold/20 rounded-xl border border-gold/20 bg-white">
        {items.map((it) => (
          <li key={it.id} className="p-4 text-sm">
            <div className="flex justify-between gap-3">
              <span className="font-medium">{it.product_name} × {it.quantity}</span>
              <span className="font-semibold">{formatINR(Number(it.line_total))}</span>
            </div>
            <p className="mt-1 text-neutral-500">
              {it.purity} · {it.weight_grams} g{it.ring_size ? ` · Size ${it.ring_size}` : ""} · {formatINR(Number(it.unit_price))} each
              {it.rate_per_gram !== null && ` (rate ${formatINR(Number(it.rate_per_gram))}/g + ${formatINR(Number(it.making_charge))} making)`}
            </p>
          </li>
        ))}
      </ul>

      <div className="mt-6 rounded-xl border border-gold/20 bg-white p-4 text-sm">
        <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(Number(order.subtotal))}</span></div>
        {order.gift_wrap && <div className="flex justify-between"><span>Gift wrap</span><span>{formatINR(Number(order.gift_wrap_fee))}</span></div>}
        <div className="mt-2 flex justify-between border-t border-gold/20 pt-2 text-lg font-semibold">
          <span>Total paid</span><span>{formatINR(Number(order.total))}</span>
        </div>
        {order.gift_message && <p className="mt-3 italic text-neutral-600">Gift message: “{order.gift_message}”</p>}
      </div>
      <div className="mt-6 flex gap-4 text-sm">
        <Link href={`/orders/${order.id}/certificate`} className="text-maroon underline">Purity certificate</Link>
        <Link href="/account" className="text-maroon underline">All my orders</Link>
        <Link href="/#catalog" className="text-maroon underline">Continue shopping</Link>
      </div>
    </div>
  );
}
