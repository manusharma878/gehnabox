import { NextResponse } from "next/server";
import { ApiError, assertCheckoutEnabled, adminClient, dbMessage, parseShipping, razorpayKeys, requireUser } from "@/lib/server/payments";

/**
 * POST /api/razorpay/order
 * Body: { shipping: {...}, giftWrap?: boolean, giftMessage?: string }
 * Header: Authorization: Bearer <Supabase access token>
 *
 * The client sends NO prices. The total is recomputed here from the shopper's
 * cart rows, the product rows and today's metal_rates (create_pending_order()
 * runs the same rule as lib/pricing.ts, with stock locked and reserved), the
 * pending order is saved, and only then is a Razorpay order created for that
 * exact amount.
 */
export async function POST(request: Request) {
  let pendingOrderId: string | null = null;
  let userId: string | null = null;
  const admin = (() => { try { return adminClient(); } catch { return null; } })();
  try {
    assertCheckoutEnabled();   // demo mode: stop before touching auth, the database or Razorpay
    const user = await requireUser(request);
    userId = user.id;
    const { keyId, keySecret } = razorpayKeys();
    if (!admin) adminClient(); // throws the configuration error

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const shipping = parseShipping(body?.shipping);
    if (body?.paymentMethod === "cod") throw new ApiError(400, "Cash on Delivery is not available yet. Please pay online.");
    const giftWrap = body?.giftWrap === true;
    const giftMessage = giftWrap && typeof body?.giftMessage === "string" ? body.giftMessage.trim().slice(0, 150) || null : null;

    const created = await admin!.rpc("create_pending_order", {
      p_user: user.id, p_gift_wrap: giftWrap, p_gift_message: giftMessage, p_shipping: shipping,
    });
    if (created.error) throw new ApiError(409, dbMessage(created.error));
    const row = (Array.isArray(created.data) ? created.data[0] : created.data) as { order_id: string; total_amount: number | string };
    pendingOrderId = row.order_id;
    const rupees = Number(row.total_amount);
    const amountPaise = Math.round(rupees * 100);
    if (!Number.isFinite(amountPaise) || amountPaise < 100) throw new ApiError(500, "Could not compute a valid order total.");

    let rz: { id?: string; error?: { description?: string } };
    try {
      const res = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
        },
        body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt: pendingOrderId, notes: { order_id: pendingOrderId } }),
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
      rz = await res.json().catch(() => ({}));
      if (!res.ok || !rz.id) {
        throw new ApiError(502, `Razorpay could not create the order: ${String(rz.error?.description ?? `HTTP ${res.status}`).replaceAll(keySecret, "***").slice(0, 200)}`);
      }
    } catch (e) {
      if (e instanceof ApiError) throw e;
      throw new ApiError(502, "Could not reach Razorpay. Please try again.");
    }

    const attach = await admin!.from("orders").update({ razorpay_order_id: rz.id }).eq("id", pendingOrderId);
    if (attach.error) throw new ApiError(500, "Could not save the payment order.");

    return NextResponse.json({
      orderId: pendingOrderId, razorpayOrderId: rz.id, amount: amountPaise, currency: "INR", keyId,
    });
  } catch (e) {
    // Don't leave stock reserved for an order that can never be paid.
    if (admin && userId && pendingOrderId) await admin.rpc("cancel_pending_order", { p_user: userId, p_order: pendingOrderId });
    if (e instanceof ApiError) return NextResponse.json({ error: e.message, ...(e.demo ? { demo: true } : {}) }, { status: e.status });
    console.error("razorpay/order failed", e);
    return NextResponse.json({ error: "Something went wrong starting the payment." }, { status: 500 });
  }
}
