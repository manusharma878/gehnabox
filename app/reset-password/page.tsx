"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase/client";

const input = "mt-1 w-full rounded-lg border border-gold/40 bg-white px-3 py-2 pr-11 outline-none focus:border-maroon";

/** Landing page of the Supabase password-reset email link: the link signs the shopper in (recovery session), then they choose a new password. */
export default function ResetPasswordPage() {
  const router = useRouter();
  const [state, setState] = useState<"checking" | "ready" | "invalid" | "done">("checking");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getSupabase();
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (s && (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN")) setState((x) => (x === "checking" ? "ready" : x));
    });
    // The client exchanges the link's token on load; give it a moment before calling the link invalid.
    const t = setTimeout(async () => {
      const { data: sess } = await supabase.auth.getSession();
      setState((x) => (x === "checking" ? (sess.session ? "ready" : "invalid") : x));
    }, 2500);
    return () => { data.subscription.unsubscribe(); clearTimeout(t); };
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const pw = String(form.get("password")), again = String(form.get("confirm"));
    if (pw !== again) return setError("The two passwords don't match.");
    setBusy(true); setError(null);
    const { error: err } = await getSupabase().auth.updateUser({ password: pw });
    setBusy(false);
    if (err) return setError(err.message);
    setState("done");
    setTimeout(() => router.push("/account"), 1800);
  }

  return (
    <div className="mx-auto max-w-sm py-8">
      <h1 className="font-serif text-3xl text-maroon">Choose a new password</h1>
      {state === "checking" && <p className="mt-6 text-neutral-500">Checking your reset link…</p>}
      {state === "invalid" && (
        <div className="mt-6 space-y-3">
          <p role="alert" className="text-sm text-red-700">This reset link is invalid or has expired. Reset links work once and for a short time.</p>
          <Link href="/login" className="inline-block rounded-full bg-maroon px-6 py-2 text-white">Request a new link</Link>
        </div>
      )}
      {state === "done" && <p role="status" className="mt-6 text-green-700">Password updated. Taking you to your account…</p>}
      {state === "ready" && (
        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          {(["password", "confirm"] as const).map((name) => (
            <label key={name} className="block text-sm">{name === "password" ? "New password" : "Confirm new password"}
              <span className="relative mt-1 block">
                <input name={name} type={show ? "text" : "password"} required minLength={6} autoComplete="new-password" className={`${input} !mt-0`} />
                {name === "password" && (
                  <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}
                    className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-neutral-500 hover:text-maroon">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />{show && <path d="M3 3l18 18" />}
                    </svg>
                  </button>
                )}
              </span>
            </label>
          ))}
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button disabled={busy} className="w-full rounded-full bg-maroon py-2.5 font-medium text-white disabled:opacity-50">{busy ? "Saving…" : "Update password"}</button>
        </form>
      )}
    </div>
  );
}
