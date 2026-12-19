"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

function safeNext() {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/account";
}

export default function LoginPage() {
  const router = useRouter();
  const { signIn, signUp, sendPasswordReset } = useAuth();
  const [mode, setMode] = useState<"in" | "up" | "forgot">("in");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email")).trim();
    const password = String(form.get("password"));
    setBusy(true); setError(null); setNotice(null);
    if (mode === "forgot") {
      if (!email) setError("Enter your email address.");
      else {
        const err = await sendPasswordReset(email);
        if (err) setError(/rate|seconds|too many/i.test(err) ? "Please wait a minute before requesting another link." : err);
        else setNotice(`If an account exists for ${email}, a reset link is on its way. Check your inbox (and spam folder).`);
      }
    } else if (mode === "in") {
      const err = await signIn(email, password);
      if (err) setError(err); else router.push(safeNext());
    } else {
      const res = await signUp(email, password, String(form.get("name")).trim());
      if (res.error) setError(res.error);
      else if (res.needsConfirmation) setNotice("Account created. Check your email to confirm, then sign in.");
      else router.push(safeNext());
    }
    setBusy(false);
  }

  const input = "mt-1 w-full rounded-lg border border-gold/40 bg-white px-3 py-2 outline-none focus:border-maroon";
  return (
    <div className="mx-auto max-w-sm py-8">
      <h1 className="font-serif text-3xl text-maroon">{mode === "in" ? "Welcome back" : mode === "up" ? "Create your account" : "Reset your password"}</h1>
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        {mode === "up" && (
          <label className="block text-sm">Full name
            <input name="name" required autoComplete="name" className={input} />
          </label>
        )}
        <label className="block text-sm">Email
          <input name="email" type="email" required autoComplete="email" className={input} />
        </label>
        {mode !== "forgot" && <label className="block text-sm">Password
          <span className="relative mt-1 block">
            <input name="password" type={showPw ? "text" : "password"} required minLength={6} autoComplete={mode === "in" ? "current-password" : "new-password"} className={`${input} !mt-0 pr-11`} />
            <button type="button" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? "Hide password" : "Show password"}
              aria-pressed={showPw} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-neutral-500 hover:text-maroon focus-visible:text-maroon">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
                {showPw && <path d="M3 3l18 18" />}
              </svg>
            </button>
          </span>
        </label>}
        {mode === "in" && (
          <button type="button" onClick={() => { setMode("forgot"); setError(null); setNotice(null); }} className="-mt-2 block text-sm text-maroon underline">
            Forgot password?
          </button>
        )}
        {mode === "forgot" && <p className="text-sm text-neutral-600">Enter your account email and we&apos;ll send you a link to choose a new password.</p>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="text-sm text-green-700">{notice}</p>}
        <button disabled={busy} className="w-full rounded-full bg-maroon py-2.5 font-medium text-white disabled:opacity-50">
          {busy ? "Please wait…" : mode === "in" ? "Sign in" : mode === "up" ? "Sign up" : "Send reset link"}
        </button>
      </form>
      <button onClick={() => { setMode(mode === "in" ? "up" : "in"); setError(null); setNotice(null); }}
        className="mt-4 text-sm text-maroon underline">
        {mode === "in" ? "New here? Create an account" : mode === "up" ? "Already have an account? Sign in" : "← Back to sign in"}
      </button>
    </div>
  );
}
