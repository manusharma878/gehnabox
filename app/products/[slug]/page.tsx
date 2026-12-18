import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProductBySlug, getRates, getRingSizes } from "@/lib/catalog";
import { computeUnitPrice, formatINR } from "@/lib/pricing";
import { AddToCart } from "@/components/AddToCart";

async function Detail({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  const [rates, sizes] = await Promise.all([
    getRates(),
    product.category === "ring" ? getRingSizes(product.id) : Promise.resolve([]),
  ]);
  const price = computeUnitPrice(product, rates);
  const rate = product.metal === "fashion" ? null : rates[product.metal];

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <div className="relative aspect-square overflow-hidden rounded-2xl border border-gold/20 bg-ivory">
        <Image src={product.image} alt={product.name} fill priority sizes="(min-width:768px) 50vw, 100vw" className="object-cover" />
      </div>
      <div>
        <p className="text-sm uppercase tracking-wider text-gold-dark">{product.category} · {product.occasion}</p>
        <h1 className="mt-1 font-serif text-3xl text-maroon">{product.name}</h1>
        <p className="mt-3 text-3xl font-semibold">{formatINR(price)}</p>
        <p className="text-xs text-neutral-500">Inclusive of making charges · price updates with the daily metal rate</p>
        <p className="mt-4 text-neutral-700">{product.description}</p>

        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-2 rounded-xl border border-gold/20 bg-white p-4 text-sm">
          <dt className="text-neutral-500">Metal</dt><dd className="capitalize">{product.metal}</dd>
          <dt className="text-neutral-500">Purity</dt><dd>{product.purity}</dd>
          <dt className="text-neutral-500">Weight</dt><dd>{product.weight_grams} g</dd>
          {rate !== null ? (
            <>
              <dt className="text-neutral-500">Today&apos;s rate</dt><dd>{formatINR(rate)} / g</dd>
              <dt className="text-neutral-500">Metal value</dt><dd>{formatINR(Math.round(product.weight_grams * rate))}</dd>
              <dt className="text-neutral-500">Making charge</dt><dd>{formatINR(product.making_charge)}</dd>
            </>
          ) : (
            <><dt className="text-neutral-500">Pricing</dt><dd>Fixed price</dd></>
          )}
        </dl>

        <AddToCart product={product} sizes={sizes} />
      </div>
    </div>
  );
}

export default function ProductPage({ params }: PageProps<"/products/[slug]">) {
  return (
    <>
      <Link href="/#catalog" className="mb-4 inline-block text-sm text-maroon hover:underline">← Back to collection</Link>
      <Suspense fallback={<div className="aspect-square max-w-md animate-pulse rounded-2xl bg-ivory" />}>
        <Detail params={params} />
      </Suspense>
    </>
  );
}
