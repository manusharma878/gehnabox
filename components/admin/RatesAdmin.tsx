"use client";

import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { useAuth } from "@/lib/auth-context";
import type { MetalRate, PricedMetal } from "@/lib/database.types";

export function RatesAdmin() {
  const { user } = useAuth();
  const [rates, setRates] = useState<MetalRate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  async function load() {
    const { data, error } = await getSupabase().from("metal_rates").select("*").order("metal");
    if (error) setError(error.message); else setRates(data);
  }
  // Initial fetch on mount; load() sets state once the request resolves.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, []);

  async function save(metal: PricedMetal, value: string) {
    const rate = Number(value);
    if (!(rate > 0)) return setError("Enter a rate greater than 0.");
    setError(null);
    const { error } = await getSupabase().from("metal_rates")
      .update({ rate_per_gram: rate, updated_at: new Date().toISOString(), updated_by: user?.id ?? null })
      .eq("metal", metal);
    if (error) return setError(error.message);
    setStatus(`${metal} rate updated — catalog prices follow on next load.`);
    await load();
  }

  if (!rates && !error) return <p className="text-neutral-500">Loading rates…</p>;
  return (
    <div className="max-w-md space-y-4">
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {rates?.map((r) => (
        <form key={r.metal} className="rounded-xl border border-gold/20 bg-white p-4"
          onSubmit={(e) => { e.preventDefault(); void save(r.metal, String(new FormData(e.currentTarget).get("rate"))); }}>
          <label className="block text-sm font-medium capitalize">{r.metal} rate (₹ per gram)
            <input name="rate" type="number" step="0.01" min="0.01" required defaultValue={r.rate_per_gram}
              className="mt-1 w-full rounded-lg border border-gold/40 px-3 py-2 font-normal" />
          </label>
          <p className="mt-1 text-xs text-neutral-500">Last updated {new Date(r.updated_at).toLocaleString("en-IN")}</p>
          <button className="mt-3 rounded-full bg-maroon px-5 py-1.5 text-sm text-white">Update</button>
        </form>
      ))}
      {status && <p role="status" className="text-sm text-green-700">{status}</p>}
    </div>
  );
}
