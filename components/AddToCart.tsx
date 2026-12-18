"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";
import type { Product, RingSize } from "@/lib/database.types";

export function AddToCart({ product, sizes }: { product: Product; sizes: RingSize[] }) {
  const router = useRouter();
  const { user, loading } = useAuth();
  const { addItem } = useCart();
  const [sizeId, setSizeId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  const isRing = product.category === "ring";
  const selected = sizes.find((s) => s.id === sizeId);
  const outOfStock = isRing ? sizes.every((s) => s.stock <= 0) : product.stock <= 0;

  async function onAdd() {
    if (!user) return router.push(`/login?next=${encodeURIComponent(`/products/${product.slug}`)}`);
    setBusy(true);
    const error = await addItem(product, sizeId);
    setBusy(false);
    setMessage(error ? { text: error, ok: false } : { text: "Added to your cart.", ok: true });
  }

  return (
    <div className="mt-6 space-y-4">
      {isRing && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Ring size (India)</legend>
          <div className="flex flex-wrap gap-2">
            {sizes.map((s) => (
              <button
                key={s.id}
                type="button"
                disabled={s.stock <= 0}
                onClick={() => { setSizeId(s.id); setMessage(null); }}
                aria-pressed={s.id === sizeId}
                className={`h-10 min-w-12 rounded-lg border px-3 text-sm transition disabled:cursor-not-allowed disabled:text-neutral-300 disabled:line-through ${
                  s.id === sizeId ? "border-maroon bg-maroon text-white" : "border-gold/40 hover:border-maroon"
                }`}
              >
                {s.size}
              </button>
            ))}
          </div>
          {selected && selected.stock <= 3 && (
            <p className="mt-2 text-sm text-amber-700">Only {selected.stock} left in this size</p>
          )}
        </fieldset>
      )}
      <button
        onClick={onAdd}
        disabled={busy || loading || outOfStock || (isRing && !sizeId && !!user)}
        className="w-full rounded-full bg-maroon py-3 font-medium text-white transition hover:bg-maroon/90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:px-10"
      >
        {outOfStock ? "Out of stock" : !user ? "Sign in to add to cart" : isRing && !sizeId ? "Select a size" : busy ? "Adding…" : "Add to cart"}
      </button>
      {message && (
        <p role="status" className={`text-sm ${message.ok ? "text-green-700" : "text-red-700"}`}>
          {message.text} {message.ok && <a href="/cart" className="underline">View cart</a>}
        </p>
      )}
    </div>
  );
}
