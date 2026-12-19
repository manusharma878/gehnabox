"use client";

import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { RATES_UPDATED_EVENT } from "@/components/RateTicker";
import { deriveRates } from "@/lib/pricing";
import type { MetalRate, RateKey } from "@/lib/database.types";

const ORDER: RateKey[] = ["gold_24k", "gold_22k", "gold_20k", "gold_18k", "silver_999", "silver_925", "gold", "silver"];
const FALLBACK_LABEL: Record<string, string> = {
  gold_24k: "Gold 24K", gold_22k: "Gold 22K", gold_20k: "Gold 20K", gold_18k: "Gold 18K",
  silver_999: "Silver 999 (fine)", silver_925: "Silver 925 (sterling)", gold: "Gold", silver: "Silver",
};
// Editing the base rate can recalculate the rates derived from it.
const DERIVES: Partial<Record<RateKey, { prefix: string; text: string }>> = {
  gold_24k: { prefix: "gold_", text: "Also recalculate 22K, 20K and 18K from this 24K rate" },
  silver_999: { prefix: "silver_", text: "Also recalculate 925 from this 999 rate" },
};
const inr = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(n);

export function RatesAdmin() {
  const { user } = useAuth();
  const [rates, setRates] = useState<MetalRate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState<RateKey | null>(null);

  async function load() {
    const { data, error } = await getSupabase().from("metal_rates").select("*");
    if (error) setError(error.message); else setRates(data);
  }
  // Initial fetch on mount; load() sets state once the request resolves.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, []);

  async function save(metal: RateKey, value: string, derive: boolean) {
    const rate = Number(value);
    if (!Number.isFinite(rate) || !(rate > 0)) return setError("Enter a rate greater than 0.");
    const current = rates?.find((r) => r.metal === metal);
    if (current && Math.abs(rate - Number(current.rate_per_gram)) / Number(current.rate_per_gram) > 0.2 &&
        !window.confirm(`That changes ${FALLBACK_LABEL[metal] ?? metal} by more than 20% (${inr(Number(current.rate_per_gram))} → ${inr(rate)}). Apply it?`)) {
      return;
    }

    // Rates to write: the edited one, plus (optionally) those derived from it.
    const updates: Record<string, number> = { [metal]: rate };
    const rule = DERIVES[metal];
    if (derive && rule) {
      const d = metal === "gold_24k" ? deriveRates(rate, 1) : deriveRates(1, rate);
      for (const [k, v] of Object.entries(d)) if (k.startsWith(rule.prefix) && k !== metal) updates[k] = v;
    }
    const existing = new Set(rates?.map((r) => r.metal));
    const now = new Date().toISOString();
    const rows = Object.entries(updates)
      .filter(([k]) => existing.has(k as RateKey))
      .map(([k, v]) => ({ metal: k as RateKey, rate_per_gram: v, updated_at: now, updated_by: user?.id ?? null }));

    setError(null); setStatus(null); setSaving(metal);
    // One request: all rows change together or not at all. RLS allows admins only.
    const { error } = await getSupabase().from("metal_rates").upsert(rows, { onConflict: "metal" });
    setSaving(null);
    if (error) return setError(error.message);
    setStatus(`Updated ${rows.map((r) => FALLBACK_LABEL[r.metal] ?? r.metal).join(", ")} — site prices follow on the next page load.`);
    window.dispatchEvent(new Event(RATES_UPDATED_EVENT)); // refresh the ticker right away
    await load();
  }

  if (!rates && !error) return <p className="text-neutral-500">Loading rates…</p>;

  // Hide the legacy 'gold'/'silver' rows when their karat mirrors exist (a DB trigger keeps them equal).
  const keys = new Set(rates?.map((r) => r.metal));
  const visible = (rates ?? [])
    .filter((r) => !(r.metal === "gold" && keys.has("gold_22k")) && !(r.metal === "silver" && keys.has("silver_925")))
    .sort((a, b) => ORDER.indexOf(a.metal) - ORDER.indexOf(b.metal));

  return (
    <section className="max-w-2xl space-y-4" aria-labelledby="rates-heading">
      <div>
        <h2 id="rates-heading" className="font-serif text-2xl text-maroon">Manage Live Metal Rates</h2>
        <p className="mt-1 text-sm text-neutral-600">
          Override any rate (₹ per gram). Every gold and silver price on the site, and the rate ticker, follows
          immediately. The daily auto-update replaces manual overrides with the live market rate.
        </p>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {status && <p role="status" className="text-sm text-green-700">{status}</p>}
      {visible.map((r) => {
        const rule = DERIVES[r.metal];
        return (
          <form key={`${r.metal}-${r.updated_at}`} className="rounded-xl border border-gold/20 bg-white p-4"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void save(r.metal, String(f.get("rate")), f.get("derive") === "on");
            }}>
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor={`rate-${r.metal}`} className="text-sm font-medium">{r.label ?? FALLBACK_LABEL[r.metal] ?? r.metal}</label>
              <span className="text-sm text-neutral-500">Current {inr(Number(r.rate_per_gram))}/g</span>
            </div>
            <div className="mt-2 flex gap-2">
              <input id={`rate-${r.metal}`} name="rate" type="number" step="0.01" min="0.01" required
                defaultValue={r.rate_per_gram} className="w-full rounded-lg border border-gold/40 px-3 py-2" />
              <button disabled={saving !== null} className="rounded-full bg-maroon px-5 py-1.5 text-sm text-white disabled:opacity-60">
                {saving === r.metal ? "Saving…" : "Update"}
              </button>
            </div>
            {rule && (
              <label className="mt-2 flex items-center gap-2 text-xs text-neutral-600">
                <input type="checkbox" name="derive" defaultChecked /> {rule.text}
              </label>
            )}
            <p className="mt-1 text-xs text-neutral-500">Last updated {new Date(r.updated_at).toLocaleString("en-IN")}</p>
          </form>
        );
      })}
    </section>
  );
}
