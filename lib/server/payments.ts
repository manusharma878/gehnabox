import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-only helpers for the Razorpay routes. Never import this from a client
 * component: it reads RAZORPAY_KEY_SECRET and SUPABASE_SERVICE_ROLE_KEY.
 */

/** Shown to shoppers while checkout is switched off (presentation / demo). */
export const DEMO_MESSAGE =
  "Demo Mode: Real payments and order placement are currently disabled for this presentation. No money was charged and no order was placed.";

/**
 * Real orders and payments are OFF unless CHECKOUT_ENABLED=true is set on the server.
 * Called first in every payment route, before any database or Razorpay work.
 */
export function assertCheckoutEnabled(): void {
  if (process.env.CHECKOUT_ENABLED !== "true") throw new ApiError(403, DEMO_MESSAGE, true);
}

export class ApiError extends Error {
  constructor(public status: number, message: string, public demo = false) { super(message); }
}

/** Service-role client (bypasses RLS). Only used for the privileged order functions. */
export function adminClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new ApiError(500, "Payments are not configured (SUPABASE_SERVICE_ROLE_KEY is missing).");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Resolves the signed-in shopper from `Authorization: Bearer <supabase access token>`. */
export async function requireUser(request: Request): Promise<{ id: string }> {
  const token = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) throw new ApiError(401, "Please sign in to continue.");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) throw new ApiError(500, "Supabase is not configured.");
  const { data, error } = await createClient(url, anon, { auth: { persistSession: false } }).auth.getUser(token);
  if (error || !data.user) throw new ApiError(401, "Your session has expired. Please sign in again.");
  return { id: data.user.id };
}

export function razorpayKeys(): { keyId: string; keySecret: string } {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) throw new ApiError(500, "Payments are not configured (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET).");
  return { keyId, keySecret };
}

export interface ShippingAddress {
  name: string; phone: string; line1: string; line2: string; city: string; state: string; pincode: string;
}

/** Validates + normalises the shipping form. Throws ApiError(400) with a shopper-readable message. */
export function parseShipping(raw: unknown): ShippingAddress {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const s = (k: string, max: number) => (typeof o[k] === "string" ? (o[k] as string).trim().slice(0, max) : "");
  const a: ShippingAddress = {
    name: s("name", 80), phone: s("phone", 20).replace(/[\s-]/g, ""), line1: s("line1", 150),
    line2: s("line2", 150), city: s("city", 60), state: s("state", 60), pincode: s("pincode", 6),
  };
  if (a.name.length < 2) throw new ApiError(400, "Enter the recipient's full name.");
  if (!/^(\+91)?[6-9]\d{9}$/.test(a.phone)) throw new ApiError(400, "Enter a valid 10-digit Indian mobile number.");
  if (a.line1.length < 5) throw new ApiError(400, "Enter your address (house no., street).");
  if (a.city.length < 2) throw new ApiError(400, "Enter your city.");
  if (a.state.length < 2) throw new ApiError(400, "Enter your state.");
  if (!/^[1-9]\d{5}$/.test(a.pincode)) throw new ApiError(400, "Enter a valid 6-digit PIN code.");
  return a;
}

/** Errors from the database functions are written for shoppers ("Only 1 left of ..."). */
export function dbMessage(error: { message: string }): string {
  return error.message.slice(0, 200);
}
