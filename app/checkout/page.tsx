"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useRequireAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";
import { getSupabase } from "@/lib/supabase/client";
import { formatINR } from "@/lib/pricing";
import { loadRazorpay, openRazorpay } from "@/lib/razorpay-client";

const GIFT_WRAP_FEE = 49;
const input = "mt-1 w-full rounded-lg border border-gold/40 bg-white px-3 py-2 text-sm outline-none focus:border-maroon";

type Method = "upi" | "card" | "cod";
const METHODS: { id: Method; label: string; hint: string }[] = [
  { id: "upi", label: "UPI / QR code", hint: "Pay with any UPI app by scanning a QR code or entering your UPI ID." },
  { id: "card", label: "Credit / Debit card", hint: "Visa, Mastercard, RuPay. Card details are entered in the secure payment window, never on our page." },
  { id: "cod", label: "Cash on Delivery", hint: "Pay in cash when your order arrives." },
];

const EMPTY = { name: "", phone: "", line1: "", line2: "", city: "", state: "", pincode: "" };

export default function CheckoutPage() {
  const router = useRouter();
  const { user, profile, loading: authLoading } = useRequireAuth();
  const { lines, subtotal, loading, refresh } = useCart();
  const [ship, setShip] = useState(EMPTY);
  const [giftWrap, setGiftWrap] = useState(false);
  const [message, setMessage] = useState("");
  const [method, setMethod] = useState<Method>("upi");
  const [demo, setDemo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (authLoading || (user && loading && lines.length === 0)) return <p className="text-neutral-500">Loading…</p>;
  if (!user) return <p className="text-neutral-500">Redirecting to sign in…</p>;
  if (lines.length === 0 && !busy) {
    return (
      <div className="py-16 text-center">
        <h1 className="font-serif text-3xl text-maroon">Nothing to check out</h1>
        <Link href="/#catalog" className="mt-5 inline-block rounded-full bg-maroon px-8 py-2.5 text-white">Browse jewellery</Link>
      </div>
    );
  }

  const total = subtotal + (giftWrap ? GIFT_WRAP_FEE : 0);
  // Prefill from the profile until the shopper edits a field.
  const value = (k: keyof typeof EMPTY) =>
    ship[k] || (k === "name" ? profile?.full_name ?? "" : k === "phone" ? profile?.phone ?? "" : "");
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setShip((s) => ({ ...s, [k]: e.target.value }));

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setDemo(null);
    try {
      const { data: sess } = await getSupabase().auth.getSession();
      const token = sess.session?.access_token;
      if (!token) throw new Error("Your session has expired. Please sign in again.");
      const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
      const shipping = {
        name: value("name"), phone: value("phone"), line1: ship.line1, line2: ship.line2,
        city: ship.city, state: ship.state, pincode: ship.pincode,
      };

      // 1. The server prices the cart from the database and creates the Razorpay order.
      const res = await fetch("/api/razorpay/order", {
        method: "POST", headers,
        body: JSON.stringify({ shipping, giftWrap, giftMessage: giftWrap ? message : null, paymentMethod: method }),
      });
      const created = await res.json().catch(() => ({}));
      if (!res.ok) {
        // Demo mode: the server refused before creating anything. Nothing was charged or placed.
        if (created.demo) { setDemo(created.error); setBusy(false); return; }
        throw new Error(created.error ?? "Could not start the payment.");
      }
      if (!(await loadRazorpay())) throw new Error("Could not load the payment window. Check your connection or ad-blocker and retry.");

      // 2. Razorpay Checkout (Test Mode when the key id starts with rzp_test_).
      const paid = await openRazorpay({
        key: created.keyId, amount: created.amount, currency: created.currency, order_id: created.razorpayOrderId,
        name: "GehnaBox", description: `Order ${String(created.orderId).slice(0, 8).toUpperCase()}`,
        prefill: { name: shipping.name, email: user?.email ?? undefined, contact: shipping.phone },
        theme: { color: "#7a1f2b" },
      });

      // 3. The server verifies the HMAC signature before anything is marked paid.
      const verified = await fetch("/api/razorpay/verify", { method: "POST", headers, body: JSON.stringify(paid) });
      const result = await verified.json().catch(() => ({}));
      if (!verified.ok) throw new Error(result.error ?? "Payment could not be verified.");

      await refresh();
      router.push(`/orders/${result.orderId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setBusy(false);
      await refresh();
    }
  }

  return (
    <form onSubmit={pay} className="mx-auto max-w-2xl">
      <h1 className="font-serif text-3xl text-maroon">Checkout</h1>
      <p className="mt-1 text-sm text-neutral-500">Choose a payment method below.</p>

      <section aria-labelledby="ship-h" className="mt-6 rounded-xl border border-gold/20 bg-white p-4">
        <h2 id="ship-h" className="font-medium">Shipping details</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">Full name
            <input required minLength={2} autoComplete="name" value={value("name")} onChange={set("name")} className={input} />
          </label>
          <label className="block text-sm">Mobile number
            <input required type="tel" inputMode="tel" autoComplete="tel" placeholder="10-digit number" value={value("phone")} onChange={set("phone")} className={input} />
          </label>
          <label className="block text-sm sm:col-span-2">Address
            <input required minLength={5} autoComplete="address-line1" placeholder="House no., street, area" value={ship.line1} onChange={set("line1")} className={input} />
          </label>
          <label className="block text-sm sm:col-span-2">Landmark / apartment <span className="text-neutral-400">(optional)</span>
            <input autoComplete="address-line2" value={ship.line2} onChange={set("line2")} className={input} />
          </label>
          <label className="block text-sm">City
            <input required autoComplete="address-level2" value={ship.city} onChange={set("city")} className={input} />
          </label>
          <label className="block text-sm">State
            <input required autoComplete="address-level1" value={ship.state} onChange={set("state")} className={input} />
          </label>
          <label className="block text-sm">PIN code
            <input required inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength={6} autoComplete="postal-code" value={ship.pincode} onChange={set("pincode")} className={input} />
          </label>
        </div>
      </section>

      <ul className="mt-6 divide-y divide-gold/20 rounded-xl border border-gold/20 bg-white">
        {lines.map((l) => (
          <li key={l.id} className="flex justify-between gap-3 p-4 text-sm">
            <span>{l.name} ({l.purityLabel}{l.size ? `, size ${l.size.size}` : l.selectedSize ? `, ${l.selectedSize}` : ""}) × {l.quantity}</span>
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
        <div className="flex justify-between"><span>Subtotal (incl. GST)</span><span>{formatINR(subtotal)}</span></div>
        {giftWrap && <div className="flex justify-between"><span>Gift wrap</span><span>{formatINR(GIFT_WRAP_FEE)}</span></div>}
        <div className="mt-2 flex justify-between border-t border-gold/20 pt-2 text-lg font-semibold">
          <span>Total</span><span>{formatINR(total)}</span>
        </div>
        <p className="mt-2 text-xs text-neutral-500">
          The amount you pay is recalculated on our server from today&apos;s rates, then locked into your order.
        </p>
      </div>

      <fieldset className="mt-6 rounded-xl border border-gold/20 bg-white p-4">
        <legend className="px-1 text-sm font-medium">Payment method</legend>
        <div className="space-y-2">
          {METHODS.map((m) => (
            <label key={m.id} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition ${method === m.id ? "border-maroon bg-maroon/5" : "border-gold/30 hover:border-gold"}`}>
              <input type="radio" name="method" value={m.id} checked={method === m.id} onChange={() => { setMethod(m.id); setDemo(null); }} className="mt-1 accent-[#7a1f2b]" />
              <span><span className="block font-medium">{m.label}</span><span className="block text-neutral-600">{m.hint}</span></span>
            </label>
          ))}
        </div>
      </fieldset>

      {demo && (
        <div role="alert" className="mt-4 rounded-xl border-2 border-gold bg-ivory p-4 text-sm text-maroon">
          <p className="font-serif text-lg">Demo Mode</p>
          <p className="mt-1 text-neutral-800">{demo}</p>
        </div>
      )}
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <button
        type="submit" disabled={busy}
        className="mt-4 w-full rounded-full bg-maroon py-3 font-medium text-white hover:bg-maroon/90 disabled:opacity-50"
      >
        {busy ? "Please wait…" : method === "cod" ? `Place order · ${formatINR(total)}` : `Pay ${formatINR(total)}`}
      </button>
    </form>
  );
}
