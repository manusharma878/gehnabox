"use client";

import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { toRateTable, type RateTable } from "@/lib/pricing";
import type { RateKey } from "@/lib/database.types";

/** Fired by the admin rates panel so the ticker refreshes immediately after an override. */
export const RATES_UPDATED_EVENT = "gehnabox:rates-updated";

const ITEMS: { key: RateKey; label: string }[] = [
  { key: "gold_22k", label: "Gold 22K" },
  { key: "gold_20k", label: "Gold 20K" },
  { key: "gold_18k", label: "Gold 18K" },
  { key: "silver_999", label: "Silver 999" },
];
const REFRESH_MS = 5 * 60 * 1000;

const fmt = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2 });

export function RateTicker() {
  const [state, setState] = useState<{ rates: RateTable; updatedAt: string | null } | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data, error } = await getSupabase().from("metal_rates").select("metal, rate_per_gram, updated_at");
        if (error || !data || !active) return; // keep showing the last good values
        const latest = data.map((r) => r.updated_at).sort().at(-1) ?? null;
        setState({ rates: toRateTable(data), updatedAt: latest });
      } catch {
        /* the ticker is informational; never break the page */
      }
    }
    void load();
    const timer = setInterval(load, REFRESH_MS);
    window.addEventListener(RATES_UPDATED_EVENT, load);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener(RATES_UPDATED_EVENT, load);
    };
  }, []);

  const shown = state ? ITEMS.filter((i) => state.rates[i.key] != null) : [];
  if (state && shown.length === 0) return null;

  return (
    <div className="bg-maroon text-ivory" role="region" aria-label="Live metal rates per gram">
      <div className="mx-auto flex min-h-8 max-w-6xl flex-wrap items-center justify-center gap-x-5 gap-y-0.5 px-4 py-1 text-xs sm:justify-start">
        <span className="font-medium uppercase tracking-wider text-gold">Rates / gram</span>
        {!state ? (
          <span className="h-3 w-48 animate-pulse rounded bg-ivory/20" aria-hidden />
        ) : (
          shown.map((i) => (
            <span key={i.key}>
              {i.label} <strong className="font-semibold">{fmt.format(state.rates[i.key]!)}</strong>
            </span>
          ))
        )}
        {state?.updatedAt && (
          <span className="ml-auto hidden text-ivory/60 sm:inline">
            Updated {new Date(state.updatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
          </span>
        )}
      </div>
    </div>
  );
}
