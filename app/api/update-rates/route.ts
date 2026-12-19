import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { deriveRates, round2 } from "@/lib/pricing";

/**
 * Daily rate engine (see vercel.json). GET /api/update-rates
 *
 *  - Auth: `Authorization: Bearer $CRON_SECRET` (Vercel Cron sends this automatically).
 *    If CRON_SECRET is not configured the route refuses to run.
 *  - With METALS_API_KEY: fetches live gold & silver (INR/gram), derives
 *    22K/20K/18K from 24K and 925 from 999, and writes metal_rates.
 *    Writing needs SUPABASE_SERVICE_ROLE_KEY (server-only; bypasses RLS).
 *  - Without METALS_API_KEY, or if the provider fails / returns implausible
 *    numbers: nothing is written and the existing Supabase rates are returned.
 *
 * Provider: metals-api.com (`latest`, USD base works on every plan; prices are per troy ounce).
 */

const TROY_OUNCE_GRAMS = 31.1034768;
// Sanity bounds (INR per gram) so a bad API response can never reprice the shop.
const GOLD_24K_BOUNDS = [2_000, 60_000] as const;
const SILVER_999_BOUNDS = [20, 1_500] as const;

/** Errors whose message is safe to return to the caller (never contains the API key). */
class LiveRateError extends Error {}

function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

async function fetchLiveRates(apiKey: string): Promise<{ gold24k: number; silver999: number }> {
  const url = new URL("https://metals-api.com/api/latest");
  url.search = new URLSearchParams({ access_key: apiKey, base: "USD", symbols: "XAU,XAG,INR" }).toString();

  let body: {
    success?: boolean;
    rates?: Record<string, number>;
    error?: { info?: string };
  };
  try {
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new LiveRateError(`Metals API responded with HTTP ${res.status}`);
    body = await res.json();
  } catch (e) {
    if (e instanceof LiveRateError) throw e;
    throw new LiveRateError("Metals API request failed"); // don't echo the underlying error (may hold the URL/key)
  }
  if (!body.success || !body.rates) {
    const info = String(body.error?.info ?? "unsuccessful response").replaceAll(apiKey, "***").slice(0, 200);
    throw new LiveRateError(`Metals API error: ${info}`);
  }

  const { rates } = body;
  const inrPerUsd = rates.INR;
  // USDXAU is USD per ounce; XAU is ounces per USD. Accept either form.
  const usdPerOz = (sym: "XAU" | "XAG") =>
    rates[`USD${sym}`] ?? (rates[sym] ? 1 / rates[sym] : NaN);
  const toInrPerGram = (sym: "XAU" | "XAG") => (usdPerOz(sym) * inrPerUsd) / TROY_OUNCE_GRAMS;

  const gold24k = round2(toInrPerGram("XAU"));
  const silver999 = round2(toInrPerGram("XAG"));
  const inBounds = (v: number, [lo, hi]: readonly [number, number]) => Number.isFinite(v) && v >= lo && v <= hi;
  if (!inBounds(gold24k, GOLD_24K_BOUNDS) || !inBounds(silver999, SILVER_999_BOUNDS)) {
    throw new LiveRateError("Metals API returned rates outside the plausible range; keeping existing rates");
  }
  return { gold24k, silver999 };
}

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) {
    return Response.json({ ok: false, error: "CRON_SECRET is not configured" }, { status: 500 });
  }
  if (!isAuthorized(request)) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return Response.json({ ok: false, error: "Supabase environment is not configured" }, { status: 500 });
  }

  // metal_rates is publicly readable, so the fallback needs no elevated key.
  const reader = createClient<Database>(url, anonKey, { auth: { persistSession: false } });
  const readCurrent = async () => {
    const { data, error } = await reader.from("metal_rates").select("metal, rate_per_gram, updated_at").order("metal");
    if (error) throw new Error("Could not read existing rates");
    return Object.fromEntries(data.map((r) => [r.metal, Number(r.rate_per_gram)]));
  };

  let current: Record<string, number>;
  try {
    current = await readCurrent();
  } catch {
    return Response.json({ ok: false, error: "Could not read existing rates" }, { status: 500 });
  }

  const apiKey = process.env.METALS_API_KEY;
  if (!apiKey) {
    return Response.json({
      ok: true, updated: false, source: "supabase",
      reason: "METALS_API_KEY is not set; existing rates left unchanged", rates: current,
    });
  }

  let live: { gold24k: number; silver999: number };
  try {
    live = await fetchLiveRates(apiKey);
  } catch (e) {
    return Response.json({
      ok: false, updated: false, source: "supabase",
      error: e instanceof LiveRateError ? e.message : "Could not fetch live rates",
      rates: current,
    }, { status: 502 });
  }

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    return Response.json({
      ok: false, updated: false, source: "supabase",
      error: "SUPABASE_SERVICE_ROLE_KEY is not set; fetched rates were not saved", rates: current,
    }, { status: 500 });
  }

  const derived = deriveRates(live.gold24k, live.silver999);
  const now = new Date().toISOString();
  const writer = createClient<Database>(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // One statement = all-or-nothing. A DB trigger mirrors gold_22k -> gold and silver_925 -> silver,
  // which are the rows the storefront and place_order() read.
  const { error } = await writer.from("metal_rates").upsert(
    Object.entries(derived).map(([metal, rate_per_gram]) => ({
      metal: metal as keyof typeof derived, rate_per_gram, updated_at: now, updated_by: null,
    })),
    { onConflict: "metal" },
  );
  if (error) {
    return Response.json({
      ok: false, updated: false, source: "supabase", error: "Could not save rates", rates: current,
    }, { status: 500 });
  }

  return Response.json({ ok: true, updated: true, source: "metals-api", rates: await readCurrent().catch(() => derived) });
}
