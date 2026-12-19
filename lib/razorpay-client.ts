"use client";

/** Minimal typing for the parts of Razorpay Checkout (checkout.js) we use. */
export interface RazorpaySuccess { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
export interface RazorpayOptions {
  key: string; amount: number; currency: string; order_id: string; name: string; description?: string;
  prefill?: { name?: string; email?: string; contact?: string };
  notes?: Record<string, string>;
  theme?: { color?: string };
  handler: (response: RazorpaySuccess) => void;
  modal?: { ondismiss?: () => void };
}
interface RazorpayInstance {
  open: () => void;
  on: (event: "payment.failed", cb: (r: { error?: { description?: string } }) => void) => void;
}
declare global { interface Window { Razorpay?: new (options: RazorpayOptions) => RazorpayInstance } }

let loading: Promise<boolean> | null = null;

/** Loads checkout.js once. Resolves false if it is blocked or offline. */
export function loadRazorpay(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  loading ??= new Promise<boolean>((resolve) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.async = true;
    s.onload = () => resolve(true);
    s.onerror = () => { loading = null; s.remove(); resolve(false); };
    document.body.appendChild(s);
  });
  return loading;
}

/** Opens the Razorpay modal. Resolves with the signed response, or rejects with a message. */
export function openRazorpay(options: Omit<RazorpayOptions, "handler" | "modal">): Promise<RazorpaySuccess> {
  return new Promise((resolve, reject) => {
    if (!window.Razorpay) return reject(new Error("Payment window could not be loaded."));
    const rzp = new window.Razorpay({
      ...options,
      handler: resolve,
      modal: { ondismiss: () => reject(new Error("Payment cancelled. Your cart is unchanged.")) },
    });
    rzp.on("payment.failed", (r) => reject(new Error(r.error?.description ?? "Payment failed. Please try again.")));
    rzp.open();
  });
}
