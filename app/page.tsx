import { Suspense } from "react";
import Link from "next/link";
import { CATEGORIES, METALS, OCCASIONS, getProducts, getRates, type CatalogFilters } from "@/lib/catalog";
import { ProductCard } from "@/components/ProductCard";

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
      href={to}
      scroll={false}
      aria-current={active ? "true" : undefined}
      className={`whitespace-nowrap rounded-full border px-4 py-1.5 text-sm capitalize transition ${
        active ? "border-maroon bg-maroon text-white" : "border-gold/40 bg-white hover:border-maroon"
      }`}
    >
      {children}
    </Link>
  );
}

async function Catalog({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const f: CatalogFilters = {
    category: one(sp.category), metal: one(sp.metal), occasion: one(sp.occasion), q: one(sp.q),
  };
  const [products, rates] = await Promise.all([getProducts(f), getRates()]);

  return (
    <>
      <div className="space-y-3">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          <Chip to={href(f, { category: undefined })} active={!f.category}>All</Chip>
          {CATEGORIES.map((c) => (
            <Chip key={c.value} to={href(f, { category: c.value })} active={f.category === c.value}>{c.label}</Chip>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-neutral-500">Metal:</span>
          {METALS.map((m) => (
            <Chip key={m} to={href(f, { metal: f.metal === m ? undefined : m })} active={f.metal === m}>{m}</Chip>
          ))}
          <span className="ml-2 text-neutral-500">Occasion:</span>
          {OCCASIONS.map((o) => (
            <Chip key={o} to={href(f, { occasion: f.occasion === o ? undefined : o })} active={f.occasion === o}>{o}</Chip>
          ))}
        </div>
        <form action="/#catalog" className="flex gap-2">
          {f.category && <input type="hidden" name="category" value={f.category} />}
          {f.metal && <input type="hidden" name="metal" value={f.metal} />}
          {f.occasion && <input type="hidden" name="occasion" value={f.occasion} />}
          <input
            name="q" defaultValue={f.q} placeholder="Search jewellery…" aria-label="Search jewellery"
            className="w-full max-w-sm rounded-full border border-gold/40 bg-white px-4 py-2 text-sm outline-none focus:border-maroon"
          />
          <button className="rounded-full border border-maroon px-5 text-sm text-maroon hover:bg-maroon hover:text-white">Search</button>
        </form>
      </div>

      <p className="mt-6 text-sm text-neutral-500">
        {products.length} piece{products.length === 1 ? "" : "s"} · Gold ₹{rates.gold?.toLocaleString("en-IN")}/g · Silver ₹{rates.silver?.toLocaleString("en-IN")}/g today
      </p>
      {products.length === 0 ? (
        <p className="mt-10 text-center text-neutral-500">
          No jewellery matches those filters. <Link href="/" className="text-maroon underline">Clear filters</Link>
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {products.map((p) => <ProductCard key={p.id} product={p} rates={rates} />)}
        </div>
      )}
    </>
  );
}

function CatalogSkeleton() {
  return (
    <div className="mt-16 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4" aria-busy="true">
      {Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-xl bg-ivory" />)}
    </div>
  );
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <>
      <section className="rounded-2xl bg-gradient-to-br from-maroon to-maroon/80 px-6 py-12 text-center text-white sm:py-16">
        <p className="text-sm uppercase tracking-[0.3em] text-gold">Gold · Silver · Fashion</p>
        <h1 className="mt-3 font-serif text-4xl sm:text-5xl">Jewellery priced at today&apos;s rate</h1>
        <p className="mx-auto mt-3 max-w-xl text-white/80">
          Every gold and silver piece is priced live from its weight and the day&apos;s metal rate, plus a transparent making charge.
        </p>
        <a href="#catalog" className="mt-6 inline-block rounded-full bg-gold px-8 py-3 font-medium text-maroon hover:bg-gold/90">Shop the collection</a>
      </section>
      <section id="catalog" className="scroll-mt-20 pt-10">
        <h2 className="mb-4 font-serif text-2xl text-maroon">The Collection</h2>
        <Suspense fallback={<CatalogSkeleton />}>
          <Catalog searchParams={searchParams} />
        </Suspense>
      </section>
    </>
  );
}
