"use client";

import Link from "next/link";
import { useState } from "react";
import { useRequireAuth } from "@/lib/auth-context";
import { ProductsAdmin } from "@/components/admin/ProductsAdmin";
import { OrdersAdmin } from "@/components/admin/OrdersAdmin";
import { RatesAdmin } from "@/components/admin/RatesAdmin";

const TABS = [
  { id: "products", label: "Products & stock" },
  { id: "orders", label: "Orders" },
  { id: "rates", label: "Live metal rates" },
] as const;

export default function AdminPage() {
  const { user, ready, isAdmin } = useRequireAuth();
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("products");

  if (!ready || !user) return <p className="text-neutral-500">Checking access…</p>;

  // UI guard only — the database enforces admin-only writes with Row Level Security.
  if (!isAdmin) {
    return (
      <div className="py-16 text-center">
        <h1 className="font-serif text-3xl text-maroon">Access denied</h1>
        <p className="mt-2 text-neutral-600">This area is for GehnaBox administrators only.</p>
        <Link href="/" className="mt-4 inline-block text-maroon underline">Back to the store</Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="font-serif text-3xl text-maroon">Admin dashboard</h1>
      <div role="tablist" className="mt-4 flex gap-2 overflow-x-auto border-b border-gold/20">
        {TABS.map((t) => (
          <button
            key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`whitespace-nowrap border-b-2 px-4 py-2 text-sm ${tab === t.id ? "border-maroon font-medium text-maroon" : "border-transparent text-neutral-500 hover:text-maroon"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="mt-6">
        {tab === "products" && <ProductsAdmin />}
        {tab === "orders" && <OrdersAdmin />}
        {tab === "rates" && <RatesAdmin />}
      </div>
    </div>
  );
}
