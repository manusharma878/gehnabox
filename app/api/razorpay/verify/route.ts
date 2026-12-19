import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { ApiError, assertCheckoutEnabled, adminClient, dbMessage, razorpayKeys, requireUser } from "@/lib/server/payments";

/**
 * POST /api/razorpay/verify
 * Body: { razorpay_order_id, razorpay_payment_id, razorpay_signature }
 * Header: Authorization: Bearer <Supabase access token>
 *
 * Razorpay signs `${order_id}|${payment_id}` with HMAC SHA-256 using the key
 * secret. Only a matching signature marks the order `paid` (and clears the cart).
 */
export async function POST(request: Request) {
  try {
    assertCheckoutEnabled();
    const user = await requireUser(request);
    const { keySecret } = razorpayKeys();

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const orderId = body?.razorpay_order_id;
    const paymentId = body?.razorpay_payment_id;
    const signature = body?.razorpay_signature;
    if (typeof orderId !== "string" || typeof paymentId !== "string" || typeof signature !== "string"
        || orderId.length > 64 || paymentId.length > 64 || signature.length > 128) {
      throw new ApiError(400, "Invalid payment response.");
    }

    const expected = createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest("hex");
    const given = Buffer.from(signature, "utf8");
    const want = Buffer.from(expected, "utf8");
    if (given.length !== want.length || !timingSafeEqual(given, want)) {
      throw new ApiError(400, "Payment signature could not be verified.");
    }

    const { data, error } = await adminClient().rpc("mark_order_paid", {
      p_user: user.id, p_razorpay_order_id: orderId, p_razorpay_payment_id: paymentId,
    });
    if (error) throw new ApiError(409, dbMessage(error));
    return NextResponse.json({ orderId: data as string, status: "paid" });
  } catch (e) {
    if (e instanceof ApiError) return NextResponse.json({ error: e.message, ...(e.demo ? { demo: true } : {}) }, { status: e.status });
    console.error("razorpay/verify failed", e);
    return NextResponse.json({ error: "Something went wrong confirming the payment." }, { status: 500 });
  }
}
