"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useRequireAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";
import { getSupabase } from "@/lib/supabase/client";
import { formatINR } from "@/lib/pricing";

const GIFT_WRAP_FEE = 49;

export default function CheckoutPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useRequireAuth();
  const { lines, subtotal, loading, refresh } = useCart();
  const [giftWrap, setGiftWrap] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (authLoading || (user && loading && lines.length === 0)) return <p className="text-neutral-500">Loading…</p>;
  if (!user) return <p className="text-neutral-500">Redirecting to sign in…</p>;
  if (lines.length === 0) {
    return (
      <div className="py-16 text-center">
        <h1 className="font-serif text-3xl text-maroon">Nothing to check out</h1>
        <Link href="/#catalog" className="mt-5 inline-block rounded-full bg-maroon px-8 py-2.5 text-white">Browse jewellery</Link>
      </div>
    );
  }

  const total = subtotal + (giftWrap ? GIFT_WRAP_FEE : 0);

  async function placeOrder() {
    setBusy(true);
    setError(null);
    // Prices and stock are recomputed and locked inside the database function.
    const { data, error } = await getSupabase().rpc("place_order", {
      p_gift_wrap: giftWrap,
      p_gift_message: giftWrap ? message.trim() || null : null,
    });
    if (error || !data) {
      setError(error?.message ?? "Could not place your order.");
      setBusy(false);
      await refresh();
      return;
    }
    await refresh();
    router.push(`/orders/${data}`);
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="font-serif text-3xl text-maroon">Checkout</h1>
      <p className="mt-1 text-sm text-neutral-500">Demo checkout — no real payment is taken.</p>

      <ul className="mt-6 divide-y divide-gold/20 rounded-xl border border-gold/20 bg-white">
        {lines.map((l) => (
          <li key={l.id} className="flex justify-between gap-3 p-4 text-sm">
            <span>{l.product.name}{l.size ? ` (size ${l.size.size})` : ""} × {l.quantity}</span>
            <span className="font-medium">{formatINR(l.lineTotal)}</span>
          </li>
        ))}
      </ul>

      <div className="mt-6 space-y-3 rounded-xl border border-gold/20 bg-white p-4">
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" checked={giftWrap} onChange={(e) => setGiftWrap(e.target.checked)} className="size-4 accent-[#7a1f2b]" />
          Gift wrap (+{formatINR(GIFT_WRAP_FEE)})
        </label>
        {giftWrap && (
          <div>
            <textarea
              value={message} onChange={(e) => setMessage(e.target.value)} maxLength={150} rows={3}
              placeholder="Gift message (optional)" aria-label="Gift message"
              className="w-full rounded-lg border border-gold/40 px-3 py-2 text-sm outline-none focus:border-maroon"
            />
            <p className="text-right text-xs text-neutral-500">{message.length}/150</p>
          </div>
        )}
      </div>

      <div className="mt-6 rounded-xl border border-gold/20 bg-white p-4 text-sm">
        <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(subtotal)}</span></div>
        {giftWrap && <div className="flex justify-between"><span>Gift wrap</span><span>{formatINR(GIFT_WRAP_FEE)}</span></div>}
        <div className="mt-2 flex justify-between border-t border-gold/20 pt-2 text-lg font-semibold">
          <span>Total</span><span>{formatINR(total)}</span>
        </div>
        <p className="mt-2 text-xs text-neutral-500">Your price is locked in when the order is placed.</p>
      </div>

      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <button
        onClick={placeOrder} disabled={busy}
        className="mt-4 w-full rounded-full bg-maroon py-3 font-medium text-white hover:bg-maroon/90 disabled:opacity-50"
      >
        {busy ? "Placing order…" : `Place order · ${formatINR(total)}`}
      </button>
    </div>
  );
}
