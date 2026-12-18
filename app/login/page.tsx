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
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email")).trim();
    const password = String(form.get("password"));
    setBusy(true); setError(null); setNotice(null);
    if (mode === "in") {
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
      <h1 className="font-serif text-3xl text-maroon">{mode === "in" ? "Welcome back" : "Create your account"}</h1>
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        {mode === "up" && (
          <label className="block text-sm">Full name
            <input name="name" required autoComplete="name" className={input} />
          </label>
        )}
        <label className="block text-sm">Email
          <input name="email" type="email" required autoComplete="email" className={input} />
        </label>
        <label className="block text-sm">Password
          <input name="password" type="password" required minLength={6} autoComplete={mode === "in" ? "current-password" : "new-password"} className={input} />
        </label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="text-sm text-green-700">{notice}</p>}
        <button disabled={busy} className="w-full rounded-full bg-maroon py-2.5 font-medium text-white disabled:opacity-50">
          {busy ? "Please wait…" : mode === "in" ? "Sign in" : "Sign up"}
        </button>
      </form>
      <button onClick={() => { setMode(mode === "in" ? "up" : "in"); setError(null); setNotice(null); }}
        className="mt-4 text-sm text-maroon underline">
        {mode === "in" ? "New here? Create an account" : "Already have an account? Sign in"}
      </button>
    </div>
  );
}
