import Image from "next/image";
import Link from "next/link";
import { computeUnitPrice, formatINR, type RateMap } from "@/lib/pricing";
import type { Product } from "@/lib/database.types";

export function ProductCard({ product, rates }: { product: Product; rates: RateMap }) {
  const price = computeUnitPrice(product, rates);
  return (
    <Link
      href={`/products/${product.slug}`}
      className="group overflow-hidden rounded-xl border border-gold/20 bg-white transition hover:shadow-lg"
    >
      <div className="relative aspect-square bg-ivory">
        <Image src={product.image} alt={product.name} fill sizes="(min-width:1024px) 25vw, 50vw" className="object-cover transition group-hover:scale-105" />
      </div>
      <div className="p-3">
        <p className="text-xs uppercase tracking-wider text-gold-dark">
          {product.metal === "fashion" ? "Fashion" : `${product.metal} · ${product.purity}`}
        </p>
        <h3 className="mt-1 line-clamp-1 font-medium">{product.name}</h3>
        <p className="mt-1 text-sm text-neutral-500">{product.weight_grams} g · {product.occasion}</p>
        <p className="mt-2 font-semibold text-maroon">{formatINR(price)}</p>
      </div>
    </Link>
  );
}
