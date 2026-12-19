"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRequireAuth } from "@/lib/auth-context";
import { getSupabase } from "@/lib/supabase/client";
import { formatINR } from "@/lib/pricing";
import type { Order } from "@/lib/database.types";

export default function AccountPage() {
  const router = useRouter();
  const { user, profile, loading, signOut, refreshProfile } = useRequireAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    getSupabase().from("orders").select("*").eq("user_id", user.id).neq("status", "pending").order("created_at", { ascending: false })
      .then(({ data }) => setOrders(data ?? []));
  }, [user]);

  if (loading || !user) return <p className="text-neutral-500">Loading…</p>;

  async function onSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const { error } = await getSupabase().from("profiles")
      .update({ full_name: String(form.get("name")).trim(), phone: String(form.get("phone")).trim() || null })
      .eq("id", user!.id);
    setSaved(error ? error.message : "Saved.");
    if (!error) await refreshProfile();
  }

  const input = "mt-1 w-full rounded-lg border border-gold/40 bg-white px-3 py-2 outline-none focus:border-maroon";
  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-serif text-3xl text-maroon">My account</h1>
          <p className="text-sm text-neutral-500">
            {user.email} {profile?.role === "admin" && <Link href="/admin" className="ml-1 rounded bg-gold/20 px-2 py-0.5 text-xs text-gold-dark">Admin dashboard</Link>}
          </p>
        </div>
        <button onClick={async () => { await signOut(); router.push("/"); }} className="rounded-full border border-maroon px-4 py-1.5 text-sm text-maroon hover:bg-maroon hover:text-white">
          Sign out
        </button>
      </div>

      <form onSubmit={onSave} key={profile?.id} className="space-y-4 rounded-xl border border-gold/20 bg-white p-5">
        <h2 className="font-medium">Profile</h2>
        <label className="block text-sm">Full name
          <input name="name" defaultValue={profile?.full_name ?? ""} className={input} />
        </label>
        <label className="block text-sm">Phone
          <input name="phone" defaultValue={profile?.phone ?? ""} className={input} />
        </label>
        <button className="rounded-full bg-maroon px-6 py-2 text-sm text-white">Save changes</button>
        {saved && <span role="status" className="ml-3 text-sm text-neutral-600">{saved}</span>}
      </form>

      <section>
        <h2 className="mb-3 font-medium">Order history</h2>
        {orders.length === 0 ? (
          <p className="text-sm text-neutral-500">No orders yet. <Link href="/#catalog" className="text-maroon underline">Start shopping</Link></p>
        ) : (
          <ul className="divide-y divide-gold/20 rounded-xl border border-gold/20 bg-white">
            {orders.map((o) => (
              <li key={o.id}>
                <Link href={`/orders/${o.id}`} className="flex justify-between p-4 text-sm hover:bg-ivory">
                  <span>#{o.id.slice(0, 8).toUpperCase()} · {new Date(o.created_at).toLocaleDateString("en-IN")} · <span className="capitalize">{o.status}</span></span>
                  <span className="font-semibold">{formatINR(Number(o.total))}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
