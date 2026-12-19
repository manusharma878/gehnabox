"use client";

import { SafeImage } from "@/components/SafeImage";
import Link from "next/link";
import { useState } from "react";
import { useRequireAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";
import { formatINR } from "@/lib/pricing";

export default function CartPage() {
  const { user, loading: authLoading } = useRequireAuth();
  const { lines, subtotal, loading, setQuantity, removeItem } = useCart();
  const [error, setError] = useState<string | null>(null);

  if (authLoading || (user && loading && lines.length === 0)) return <p className="text-neutral-500">Loading your cart…</p>;
  if (!user) return <p className="text-neutral-500">Redirecting to sign in…</p>;
  if (lines.length === 0) {
    return (
      <div className="py-16 text-center">
        <h1 className="font-serif text-3xl text-maroon">Your cart is empty</h1>
        <Link href="/#catalog" className="mt-5 inline-block rounded-full bg-maroon px-8 py-2.5 text-white">Browse jewellery</Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="font-serif text-3xl text-maroon">Your cart</h1>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      <ul className="mt-6 divide-y divide-gold/20 rounded-xl border border-gold/20 bg-white">
        {lines.map((l) => (
          <li key={l.id} className="flex gap-4 p-4">
            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-ivory">
              <SafeImage src={l.imageUrl} alt="" fill sizes="80px" className="object-cover" fallback="/placeholders/necklace.svg" />
            </div>
            <div className="min-w-0 flex-1">
              <Link href={`/products/${l.product.slug}`} className="font-medium hover:text-maroon">{l.name}</Link>
              <p className="text-sm text-neutral-500">
                {l.purityLabel}{l.size ? ` · Size ${l.size.size}` : l.selectedSize ? ` · ${l.selectedSize}` : ""} · {formatINR(l.unitPrice)} each
              </p>
              <div className="mt-2 flex items-center gap-3 text-sm">
                <div className="flex items-center rounded-full border border-gold/40">
                  <button aria-label="Decrease quantity" disabled={l.quantity <= 1} className="px-3 py-1 disabled:opacity-30"
                    onClick={async () => setError(await setQuantity(l.id, l.quantity - 1))}>−</button>
                  <span className="w-6 text-center">{l.quantity}</span>
                  <button aria-label="Increase quantity" className="px-3 py-1"
                    onClick={async () => setError(await setQuantity(l.id, l.quantity + 1))}>+</button>
                </div>
                <button onClick={() => removeItem(l.id)} className="text-neutral-500 underline hover:text-maroon">Remove</button>
              </div>
            </div>
            <p className="font-semibold">{formatINR(l.lineTotal)}</p>
          </li>
        ))}
      </ul>
      <div className="mt-6 ml-auto max-w-sm rounded-xl border border-gold/20 bg-white p-4">
        <div className="flex justify-between text-lg font-semibold"><span>Subtotal</span><span>{formatINR(subtotal)}</span></div>
        <p className="mt-1 text-xs text-neutral-500">Includes making charges and 3% GST. Prices reflect today&apos;s gold and silver rates until you place an order.</p>
        <Link href="/checkout" className="mt-4 block w-full rounded-full bg-maroon py-3 text-center font-medium text-white hover:bg-maroon/90">
          Proceed to checkout
        </Link>
      </div>
    </div>
  );
}
