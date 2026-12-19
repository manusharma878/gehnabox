import Link from "next/link";
import { ProductCard } from "@/components/ProductCard";
import { METALS, OCCASIONS, PURITIES, SORTS, getCatalog, type CatalogFilters } from "@/lib/catalog";
import { PURITY_LABEL, formatINR } from "@/lib/pricing";

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function href(f: CatalogFilters, patch: Partial<CatalogFilters>) {
  const merged = { ...f, ...patch };
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(merged)) if (v) qs.set(k, v);
  const s = qs.toString();
  return `/${s ? `?${s}` : ""}#catalog`;
}

function Chip({ to, active, children }: { to: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={to} scroll={false} aria-current={active ? "true" : undefined}
      className={`whitespace-nowrap rounded-full border px-4 py-1.5 text-sm capitalize transition ${
        active ? "border-maroon bg-maroon text-white" : "border-gold/40 bg-white hover:border-maroon"
      }`}
    >
      {children}
    </Link>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-16 shrink-0 text-xs font-medium uppercase tracking-wider text-neutral-500">{label}</span>
      <div className="-mr-4 flex gap-2 overflow-x-auto pb-1 pr-4">{children}</div>
    </div>
  );
}

export async function Catalog({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const f: CatalogFilters = {
    category: one(sp.category), metal: one(sp.metal), purity: one(sp.purity),
    occasion: one(sp.occasion), sort: one(sp.sort), q: one(sp.q),
  };
  const { items, rates, categories } = await getCatalog(f);
  const active = Boolean(f.category || f.metal || f.purity || f.occasion || f.q);
  const toggle = <K extends keyof CatalogFilters>(key: K, value: string) =>
    href(f, { [key]: f[key] === value ? undefined : value } as Partial<CatalogFilters>);

  return (
    <>
      <div className="space-y-3">
        <Row label="Category">
          <Chip to={href(f, { category: undefined })} active={!f.category}>All</Chip>
          {categories.map((c) => <Chip key={c.name} to={toggle("category", c.name)} active={f.category === c.name}>{c.name}</Chip>)}
        </Row>
        <Row label="Metal">
          {METALS.map((m) => <Chip key={m} to={toggle("metal", m)} active={f.metal === m}>{m}</Chip>)}
        </Row>
        <Row label="Purity">
          {PURITIES.map((p) => <Chip key={p} to={toggle("purity", p)} active={f.purity === p}>{PURITY_LABEL[p]}</Chip>)}
        </Row>
        <Row label="Occasion">
          {OCCASIONS.map((o) => <Chip key={o} to={toggle("occasion", o)} active={f.occasion === o}>{o}</Chip>)}
        </Row>
        <Row label="Sort">
          {SORTS.map((s) => <Chip key={s.value} to={toggle("sort", s.value)} active={f.sort === s.value}>{s.label}</Chip>)}
        </Row>
        <form action="/#catalog" className="flex gap-2 pt-1">
          {(["category", "metal", "purity", "occasion", "sort"] as const).map((k) =>
            f[k] ? <input key={k} type="hidden" name={k} value={f[k]} /> : null)}
          <input
            name="q" defaultValue={f.q} placeholder="Search jewellery…" aria-label="Search jewellery"
            className="w-full max-w-sm rounded-full border border-gold/40 bg-white px-4 py-2 text-sm outline-none focus:border-maroon"
          />
          <button className="rounded-full border border-maroon px-5 text-sm text-maroon hover:bg-maroon hover:text-white">Search</button>
        </form>
      </div>

      <p className="mt-6 text-sm text-neutral-500" aria-live="polite">
        {items.length} piece{items.length === 1 ? "" : "s"}
        {rates.gold_22k != null && <> · 22K gold {formatINR(rates.gold_22k)}/g</>}
        {rates.silver_925 != null && <> · 925 silver {formatINR(rates.silver_925)}/g</>}
        {rates.gold_22k == null && rates.gold != null && <> · Gold {formatINR(rates.gold)}/g</>}
        {rates.silver_925 == null && rates.silver != null && <> · Silver {formatINR(rates.silver)}/g</>}
        {" "}today · prices include making charges and GST
        {f.purity && <> · priced at {PURITY_LABEL[f.purity]}</>}
        {active && <> · <Link href={href({}, { sort: f.sort })} className="text-maroon underline">Clear filters</Link></>}
      </p>
      {items.length === 0 ? (
        <p className="mt-10 text-center text-neutral-500">
          No jewellery matches those filters. <Link href="/#catalog" className="text-maroon underline">Clear filters</Link>
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
          {items.map((item) => <ProductCard key={item.product.id} item={item} />)}
        </div>
      )}
    </>
  );
}
