"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";
import { useHydrated } from "@/lib/use-hydrated";
import {
  GST_RATE, PURITY_LABEL, allowedPurities, computeProductPrice, defaultPurity, formatINR, type RateTable,
} from "@/lib/pricing";
import type { Product, RingSize } from "@/lib/database.types";

const pill = (on: boolean) =>
  `h-10 min-w-12 rounded-lg border px-3 text-sm transition disabled:cursor-not-allowed disabled:text-neutral-300 disabled:line-through ${
    on ? "border-maroon bg-maroon text-white" : "border-gold/40 bg-white hover:border-maroon"
  }`;

function sizeLegend(p: Product) {
  if (p.category === "ring") return "Ring size (India)";
  if (p.base_size?.endsWith(" in")) return "Length";
  if (p.category === "bangle") return "Bangle size";
  return "Size";
}

export function ProductPurchase({
  product, ringSizes, rates, initialPurity,
}: { product: Product; ringSizes: RingSize[]; rates: RateTable; initialPurity?: string }) {
  const router = useRouter();
  const { user: authUser, loading: authLoading } = useAuth();
  const hydrated = useHydrated();
  const user = hydrated ? authUser : null; // keep the first client render identical to the server HTML
  const loading = !hydrated || authLoading;
  const { addItem } = useCart();

  const def = defaultPurity(product);
  const purities = allowedPurities(product);
  const isRing = product.category === "ring";
  const labels = product.sizes ?? [];

  const [purity, setPurity] = useState<string | null>(initialPurity && purities.includes(initialPurity) ? initialPurity : def);
  const [sizeLabel, setSizeLabel] = useState<string | null>(!isRing && labels.length ? product.base_size ?? labels[0] : null);
  const [ringSizeId, setRingSizeId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  const ring = ringSizes.find((s) => s.id === ringSizeId);
  const sizeKey = isRing ? (ring ? String(ring.size) : null) : sizeLabel;
  const outOfStock = isRing ? ringSizes.every((s) => s.stock <= 0) : product.stock <= 0;

  const price = useMemo(() => {
    try { return computeProductPrice(product, { purity, size: sizeKey }, rates); } catch { return null; }
  }, [product, purity, sizeKey, rates]);

  async function onAdd() {
    if (!user) return router.push(`/login?next=${encodeURIComponent(`/products/${product.slug}`)}`);
    setBusy(true);
    const error = await addItem(product, ringSizeId, {
      // Defaults are stored as null so they follow the product's own settings.
      purity: purity && purity !== def ? purity : null,
      sizeLabel: !isRing && sizeLabel && sizeLabel !== product.base_size ? sizeLabel : null,
    });
    setBusy(false);
    setMessage(error ? { text: error, ok: false } : { text: "Added to your cart.", ok: true });
  }

  const row = "flex items-baseline justify-between gap-4 py-2";
  return (
    <div>
      <div aria-live="polite">
        {price ? (
          <>
            <p className="text-3xl font-semibold text-maroon">{formatINR(price.total)}</p>
            <p className="text-xs text-neutral-500">
              {price.fixed ? "Inclusive of all taxes" : "Inclusive of making charges and 3% GST · updates with today's metal rate"}
            </p>
          </>
        ) : (
          <p className="text-neutral-500">Price unavailable right now. Please try again shortly.</p>
        )}
      </div>

      {purities.length > 0 && (
        <fieldset className="mt-6">
          <legend className="mb-2 text-sm font-medium">Purity</legend>
          <div className="flex flex-wrap gap-2">
            {purities.map((p) => (
              <button key={p} type="button" aria-pressed={p === purity} className={pill(p === purity)}
                onClick={() => { setPurity(p); setMessage(null); }}>
                {PURITY_LABEL[p] ?? p}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {isRing && (
        <fieldset className="mt-5">
          <legend className="mb-2 text-sm font-medium">{sizeLegend(product)}</legend>
          <div className="flex flex-wrap gap-2">
            {ringSizes.map((s) => (
              <button key={s.id} type="button" disabled={s.stock <= 0} aria-pressed={s.id === ringSizeId}
                className={pill(s.id === ringSizeId)} onClick={() => { setRingSizeId(s.id); setMessage(null); }}>
                {s.size}
              </button>
            ))}
          </div>
          {ring && ring.stock <= 3 && <p className="mt-2 text-sm text-amber-700">Only {ring.stock} left in this size</p>}
        </fieldset>
      )}

      {!isRing && labels.length > 0 && (
        <fieldset className="mt-5">
          <legend className="mb-2 text-sm font-medium">{sizeLegend(product)}</legend>
          <div className="flex flex-wrap gap-2">
            {labels.map((l) => (
              <button key={l} type="button" aria-pressed={l === sizeLabel} className={pill(l === sizeLabel)}
                onClick={() => { setSizeLabel(l); setMessage(null); }}>
                {l}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {price && (
        <section aria-labelledby="breakup" className="mt-6 rounded-xl border border-gold/30 bg-white p-4">
          <h2 id="breakup" className="font-serif text-lg text-maroon">Price breakup</h2>
          {price.fixed ? (
            <dl className="mt-2 divide-y divide-gold/15 text-sm">
              <div className={row}><dt>Price</dt><dd>{formatINR(price.total)}</dd></div>
              <div className={`${row} font-semibold`}><dt>Grand total</dt><dd>{formatINR(price.total)}</dd></div>
            </dl>
          ) : (
            <dl className="mt-2 divide-y divide-gold/15 text-sm">
              <div className={row}>
                <dt>Metal value<span className="block text-xs text-neutral-500">{formatINR(price.rate!)}/g × {price.weight} g</span></dt>
                <dd>{formatINR(price.metalValue)}</dd>
              </div>
              <div className={row}>
                <dt>Making charges
                  {product.making_charge_per_gram != null && (
                    <span className="block text-xs text-neutral-500">{formatINR(Number(product.making_charge_per_gram))}/g × {price.weight} g</span>
                  )}
                </dt>
                <dd>{formatINR(price.makingCharges)}</dd>
              </div>
              <div className={row}><dt>Stone value</dt><dd>{price.stoneValue > 0 ? formatINR(price.stoneValue) : "—"}</dd></div>
              <div className={row}><dt>GST ({GST_RATE * 100}%)</dt><dd>{formatINR(price.gst)}</dd></div>
              <div className={`${row} text-base font-semibold text-maroon`}><dt>Grand total</dt><dd>{formatINR(price.total)}</dd></div>
            </dl>
          )}
        </section>
      )}

      <div className="mt-6 space-y-3">
        <button
          onClick={onAdd}
          disabled={busy || loading || outOfStock || !price || (isRing && !ringSizeId && !!user)}
          className="w-full rounded-full bg-maroon py-3 font-medium text-white transition hover:bg-maroon/90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:px-10"
        >
          {outOfStock ? "Out of stock" : !user ? "Sign in to add to cart" : isRing && !ringSizeId ? "Select a size" : busy ? "Adding…" : "Add to cart"}
        </button>
        {message && (
          <p role="status" className={`text-sm ${message.ok ? "text-green-700" : "text-red-700"}`}>
            {message.text} {message.ok && <a href="/cart" className="underline">View cart</a>}
          </p>
        )}
      </div>
    </div>
  );
}
