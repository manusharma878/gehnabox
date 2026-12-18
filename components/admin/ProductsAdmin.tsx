"use client";

import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { CATEGORIES, METALS, OCCASIONS } from "@/lib/catalog";
import type { Product, RingSize } from "@/lib/database.types";

const DEFAULT_SIZES = [10, 12, 14, 16, 18, 20, 22];
const input = "mt-1 w-full rounded-lg border border-gold/40 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-maroon";

const slugify = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

type FormState = {
  name: string; slug: string; description: string; category: Product["category"]; metal: Product["metal"];
  weight_grams: string; purity: string; making_charge: string; fixed_price: string; image: string;
  occasion: Product["occasion"]; stock: string; is_active: boolean;
};

function toForm(p?: Product): FormState {
  return {
    name: p?.name ?? "", slug: p?.slug ?? "", description: p?.description ?? "",
    category: p?.category ?? "necklace", metal: p?.metal ?? "gold",
    weight_grams: String(p?.weight_grams ?? ""), purity: p?.purity ?? "22K",
    making_charge: String(p?.making_charge ?? 0), fixed_price: p?.fixed_price != null ? String(p.fixed_price) : "",
    image: p?.image ?? "", occasion: p?.occasion ?? "daily", stock: String(p?.stock ?? 0), is_active: p?.is_active ?? true,
  };
}

function ProductForm({ product, sizes, onSaved, onCancel }: {
  product?: Product; sizes: RingSize[]; onSaved: () => void; onCancel: () => void;
}) {
  const [f, setF] = useState<FormState>(() => toForm(product));
  const sizeNums = [...new Set([...DEFAULT_SIZES, ...sizes.map((s) => s.size)])].sort((a, b) => a - b);
  const [sizeStock, setSizeStock] = useState<Record<number, string>>(
    () => Object.fromEntries(sizeNums.map((n) => [n, String(sizes.find((s) => s.size === n)?.stock ?? 0)])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((prev) => ({ ...prev, [k]: v }));
  const isRing = f.category === "ring";
  const isFashion = f.metal === "fashion";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const supabase = getSupabase();
    const row = {
      name: f.name.trim(), slug: f.slug.trim() || slugify(f.name), description: f.description.trim() || null,
      category: f.category, metal: f.metal, weight_grams: Number(f.weight_grams), purity: f.purity.trim(),
      making_charge: isFashion ? 0 : Number(f.making_charge || 0),
      fixed_price: isFashion ? Number(f.fixed_price) : null,
      image: f.image.trim() || `/placeholders/${f.category}.svg`,
      occasion: f.occasion, stock: isRing ? 0 : Math.max(0, Math.floor(Number(f.stock || 0))), is_active: f.is_active,
    };
    const res = product
      ? await supabase.from("products").update(row).eq("id", product.id).select().single()
      : await supabase.from("products").insert(row).select().single();
    if (res.error) { setError(res.error.message); setBusy(false); return; }
    if (isRing) {
      const rows = sizeNums.map((n) => ({
        product_id: res.data.id, size: n, stock: Math.max(0, Math.floor(Number(sizeStock[n] || 0))),
      }));
      const { error } = await supabase.from("ring_sizes").upsert(rows, { onConflict: "product_id,size" });
      if (error) { setError(error.message); setBusy(false); return; }
    }
    setBusy(false);
    onSaved();
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-maroon/30 bg-white p-5">
      <h3 className="font-medium">{product ? `Edit ${product.name}` : "Add product"}</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm">Name
          <input required value={f.name} onChange={(e) => { set("name", e.target.value); if (!product) set("slug", slugify(e.target.value)); }} className={input} />
        </label>
        <label className="text-sm">Slug (URL)
          <input required value={f.slug} onChange={(e) => set("slug", slugify(e.target.value))} className={input} />
        </label>
        <label className="text-sm">Category
          <select value={f.category} onChange={(e) => set("category", e.target.value as FormState["category"])} className={input}>
            {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </label>
        <label className="text-sm">Metal
          <select value={f.metal} onChange={(e) => set("metal", e.target.value as FormState["metal"])} className={input}>
            {METALS.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
        <label className="text-sm">Weight (grams)
          <input required type="number" step="0.001" min="0.001" value={f.weight_grams} onChange={(e) => set("weight_grams", e.target.value)} className={input} />
        </label>
        <label className="text-sm">Purity
          <input required value={f.purity} onChange={(e) => set("purity", e.target.value)} className={input} />
        </label>
        {isFashion ? (
          <label className="text-sm">Fixed price (₹)
            <input required type="number" min="1" step="0.01" value={f.fixed_price} onChange={(e) => set("fixed_price", e.target.value)} className={input} />
          </label>
        ) : (
          <label className="text-sm">Making charge (₹)
            <input required type="number" min="0" step="0.01" value={f.making_charge} onChange={(e) => set("making_charge", e.target.value)} className={input} />
          </label>
        )}
        <label className="text-sm">Occasion
          <select value={f.occasion} onChange={(e) => set("occasion", e.target.value as FormState["occasion"])} className={input}>
            {OCCASIONS.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </label>
        <label className="text-sm sm:col-span-2">Image path or URL
          <input value={f.image} onChange={(e) => set("image", e.target.value)} placeholder={`/placeholders/${f.category}.svg`} className={input} />
        </label>
        <label className="text-sm sm:col-span-2">Description
          <textarea rows={2} value={f.description} onChange={(e) => set("description", e.target.value)} className={input} />
        </label>
        {!isRing && (
          <label className="text-sm">Stock count
            <input required type="number" min="0" step="1" value={f.stock} onChange={(e) => set("stock", e.target.value)} className={input} />
          </label>
        )}
        <label className="flex items-center gap-2 self-end text-sm">
          <input type="checkbox" checked={f.is_active} onChange={(e) => set("is_active", e.target.checked)} className="size-4 accent-[#7a1f2b]" />
          Visible in store
        </label>
      </div>
      {isRing && (
        <fieldset>
          <legend className="text-sm font-medium">Stock per ring size</legend>
          <div className="mt-2 grid grid-cols-3 gap-3 sm:grid-cols-5">
            {sizeNums.map((n) => (
              <label key={n} className="text-xs text-neutral-500">Size {n}
                <input type="number" min="0" step="1" value={sizeStock[n] ?? "0"}
                  onChange={(e) => setSizeStock((prev) => ({ ...prev, [n]: e.target.value }))} className={input} />
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex gap-3">
        <button disabled={busy} className="rounded-full bg-maroon px-6 py-2 text-sm text-white disabled:opacity-50">{busy ? "Saving…" : "Save product"}</button>
        <button type="button" onClick={onCancel} className="rounded-full border border-gold/40 px-6 py-2 text-sm">Cancel</button>
      </div>
    </form>
  );
}

export function ProductsAdmin() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [sizes, setSizes] = useState<RingSize[]>([]);
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const supabase = getSupabase();
    const [p, s] = await Promise.all([
      supabase.from("products").select("*").order("category").order("name"),
      supabase.from("ring_sizes").select("*"),
    ]);
    if (p.error || s.error) return setError((p.error ?? s.error)!.message);
    setProducts(p.data); setSizes(s.data);
  }
  // Initial fetch on mount; load() sets state once the request resolves.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, []);

  async function updateStock(p: Product, value: string) {
    const stock = Math.max(0, Math.floor(Number(value)));
    if (Number.isNaN(stock) || stock === p.stock) return;
    setError(null);
    const { error } = await getSupabase().from("products").update({ stock }).eq("id", p.id);
    if (error) setError(error.message);
    await load();
  }

  async function remove(p: Product) {
    if (!confirm(`Delete “${p.name}”? Past orders keep their details. This cannot be undone.`)) return;
    setError(null);
    const { error } = await getSupabase().from("products").delete().eq("id", p.id);
    if (error) setError(error.message);
    await load();
  }

  if (!products && !error) return <p className="text-neutral-500">Loading products…</p>;
  if (editing) {
    const p = editing === "new" ? undefined : editing;
    return (
      <ProductForm
        key={p?.id ?? "new"} product={p} sizes={p ? sizes.filter((s) => s.product_id === p.id) : []}
        onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }}
      />
    );
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm text-neutral-500">{products?.length ?? 0} products</p>
        <button onClick={() => setEditing("new")} className="rounded-full bg-maroon px-5 py-1.5 text-sm text-white">+ Add product</button>
      </div>
      {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
      {products?.length === 0 && <p className="text-neutral-500">No products yet. Add your first one.</p>}
      <div className="overflow-x-auto rounded-xl border border-gold/20 bg-white">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-ivory text-xs uppercase text-neutral-500">
            <tr><th className="p-3">Product</th><th>Category</th><th>Metal</th><th>Stock</th><th>Status</th><th /></tr>
          </thead>
          <tbody className="divide-y divide-gold/10">
            {products?.map((p) => {
              const ringTotal = sizes.filter((s) => s.product_id === p.id).reduce((n, s) => n + s.stock, 0);
              return (
                <tr key={p.id}>
                  <td className="p-3 font-medium">{p.name}</td>
                  <td className="capitalize">{p.category}</td>
                  <td className="capitalize">{p.metal}</td>
                  <td>
                    {p.category === "ring" ? (
                      <span title="Edit the product to change per-size stock">{ringTotal} (sizes)</span>
                    ) : (
                      <input
                        type="number" min="0" defaultValue={p.stock} aria-label={`Stock for ${p.name}`}
                        onBlur={(e) => updateStock(p, e.target.value)}
                        className="w-20 rounded border border-gold/40 px-2 py-1"
                      />
                    )}
                  </td>
                  <td>{p.is_active ? "Live" : <span className="text-neutral-400">Hidden</span>}</td>
                  <td className="space-x-3 whitespace-nowrap pr-3 text-right">
                    <button onClick={() => setEditing(p)} className="text-maroon underline">Edit</button>
                    <button onClick={() => remove(p)} className="text-red-700 underline">Delete</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
