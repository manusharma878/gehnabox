"use client";

import { use } from "react";
import Link from "next/link";
import { useRequireAuth } from "@/lib/auth-context";
import { useOrder } from "@/lib/use-order";
import { formatINR } from "@/lib/pricing";

export function CertificateView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { user, loading } = useRequireAuth();
  const state = useOrder(id, user?.id);

  if (loading || !user || state === null) return <p className="text-neutral-500">Loading certificate…</p>;
  if (state === "error") return <p role="alert" className="text-red-700">Could not load this certificate.</p>;
  if (state === "missing") {
    return (
      <div className="py-16 text-center">
        <h1 className="font-serif text-3xl text-maroon">Certificate not found</h1>
        <p className="mt-2 text-neutral-600">This order doesn&apos;t exist or belongs to another account.</p>
        <Link href="/account" className="mt-4 inline-block text-maroon underline">Back to my account</Link>
      </div>
    );
  }

  const { order, items } = state;
  const ref = order.id.slice(0, 8).toUpperCase();
  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-center justify-between print:hidden">
        <Link href={`/orders/${order.id}`} className="text-sm text-maroon hover:underline">← Back to order</Link>
        <button onClick={() => window.print()} className="rounded-full border border-maroon px-4 py-1.5 text-sm text-maroon hover:bg-maroon hover:text-white">Print / save PDF</button>
      </div>
      <div className="space-y-6">
        {items.map((it, idx) => (
          <section key={it.id} className="rounded-xl border-2 border-gold bg-ivory p-6 text-center break-inside-avoid">
            <p className="text-xs uppercase tracking-[0.3em] text-gold-dark">GehnaBox</p>
            <h1 className="mt-1 font-serif text-2xl text-maroon">Certificate of Purity</h1>
            <p className="mt-4 font-serif text-xl">{it.product_name}</p>
            <dl className="mx-auto mt-4 grid max-w-sm grid-cols-2 gap-x-4 gap-y-1 text-left text-sm">
              <dt className="text-neutral-500">Metal</dt><dd className="capitalize">{it.metal}</dd>
              <dt className="text-neutral-500">Purity</dt><dd>{it.purity}</dd>
              <dt className="text-neutral-500">Weight</dt><dd>{it.weight_grams} g</dd>
              {it.ring_size && (<><dt className="text-neutral-500">Ring size</dt><dd>{it.ring_size}</dd></>)}
              <dt className="text-neutral-500">Quantity</dt><dd>{it.quantity}</dd>
              <dt className="text-neutral-500">Price paid (each)</dt><dd>{formatINR(Number(it.unit_price))}</dd>
            </dl>
            <p className="mt-4 text-xs text-neutral-500">
              Certificate no. GB-{ref}-{idx + 1} · Order #{ref} · Issued {new Date(order.created_at).toLocaleDateString("en-IN")}
            </p>
            {it.metal === "fashion" && <p className="mt-1 text-xs text-neutral-500">Fashion jewellery — not precious metal.</p>}
          </section>
        ))}
      </div>
    </div>
  );
}
