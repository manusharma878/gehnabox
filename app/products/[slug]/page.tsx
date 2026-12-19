import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SafeImage } from "@/components/SafeImage";
import { ProductPurchase } from "@/components/ProductPurchase";
import { FALLBACK_IMAGE, categoryOf, productImage, getProductBySlug, getRates, getRingSizes } from "@/lib/catalog";
import { defaultPurity } from "@/lib/pricing";

type SP = Promise<Record<string, string | string[] | undefined>>;

async function Detail({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: SP }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  const [rates, ringSizes] = await Promise.all([
    getRates(),
    product.category === "ring" ? getRingSizes(product.id) : Promise.resolve([]),
  ]);
  const wanted = Array.isArray(sp.purity) ? sp.purity[0] : sp.purity;
  const weight = Number(product.net_weight_grams ?? product.weight_grams);

  return (
    <div className="grid gap-8 md:grid-cols-2 lg:gap-12">
      <div className="md:sticky md:top-32 md:self-start">
        <div className="relative aspect-square overflow-hidden rounded-2xl border border-gold/20 bg-ivory">
          <SafeImage
            src={productImage(product)} alt={product.name} fill priority
            sizes="(min-width:768px) 50vw, 100vw" fallback={FALLBACK_IMAGE[product.category]}
            className="object-cover"
          />
        </div>
      </div>
      <div>
        <p className="text-sm uppercase tracking-wider text-gold-dark">{categoryOf(product)} · {product.occasion}</p>
        <h1 className="mt-1 font-serif text-3xl text-maroon">{product.name}</h1>
        {product.hallmark_certified && (
          <p className="mt-2 inline-block rounded-full border border-gold/40 bg-ivory px-3 py-0.5 text-xs font-medium text-gold-dark">
            BIS hallmark certified
          </p>
        )}
        <div className="mt-4">
          <ProductPurchase product={product} ringSizes={ringSizes} rates={rates} initialPurity={wanted} />
        </div>
        <p className="mt-6 text-neutral-700">{product.description}</p>
        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-2 rounded-xl border border-gold/20 bg-white p-4 text-sm">
          <dt className="text-neutral-500">Metal</dt><dd className="capitalize">{product.metal}</dd>
          {defaultPurity(product) && <><dt className="text-neutral-500">Listed purity</dt><dd>{product.purity}</dd></>}
          <dt className="text-neutral-500">Net weight</dt>
          <dd>{weight} g{product.base_size ? ` (at ${product.base_size})` : ""}</dd>
          <dt className="text-neutral-500">Making charge</dt>
          <dd>{product.making_charge_per_gram != null ? `₹${Number(product.making_charge_per_gram)}/g` : "Flat"}</dd>
        </dl>
        {product.base_size && (
          <p className="mt-2 text-xs text-neutral-500">Weight, and so price, is adjusted for the size you select. Final weight may vary slightly.</p>
        )}
      </div>
    </div>
  );
}

export default function ProductPage({ params, searchParams }: PageProps<"/products/[slug]">) {
  return (
    <>
      <Link href="/#catalog" className="mb-4 inline-block text-sm text-maroon hover:underline">← Back to collection</Link>
      <Suspense fallback={<div className="aspect-square max-w-md animate-pulse rounded-2xl bg-ivory" />}>
        <Detail params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}
