import Link from "next/link";
import { SafeImage } from "@/components/SafeImage";
import { FALLBACK_IMAGE, categoryOf, productImage, type CatalogItem } from "@/lib/catalog";
import { PURITY_LABEL, formatINR } from "@/lib/pricing";

export function ProductCard({ item, priority = false }: { item: CatalogItem; priority?: boolean }) {
  const { product, price, purity } = item;
  const weight = Number(product.net_weight_grams ?? product.weight_grams);
  const query = purity && purity !== product.default_purity ? `?purity=${encodeURIComponent(purity)}` : "";
  return (
    <Link
      href={`/products/${product.slug}${query}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-gold/20 bg-white transition hover:shadow-lg focus-visible:outline-2 focus-visible:outline-maroon"
    >
      <div className="relative aspect-square bg-ivory">
        <SafeImage
          src={productImage(product)} alt={product.name} fill priority={priority}
          sizes="(min-width:1024px) 25vw, (min-width:768px) 33vw, 50vw"
          fallback={FALLBACK_IMAGE[product.category]}
          className="object-cover transition duration-300 group-hover:scale-105"
        />
        {product.hallmark_certified && (
          <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[#6b5214] shadow-sm">
            Hallmarked
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-3">
        <p className="text-xs font-medium uppercase tracking-wider text-[#6b5214]">
          {purity ? `${product.metal} · ${PURITY_LABEL[purity] ?? purity}` : "Fashion"} · {categoryOf(product)}
        </p>
        <h3 className="mt-1 line-clamp-2 min-h-[2.5rem] text-sm font-medium leading-snug sm:text-base">{product.name}</h3>
        <p className="mt-1 text-xs font-medium capitalize text-neutral-700">{purity ? `${weight} g · ` : ""}{product.occasion}</p>
        <p className="mt-auto pt-2 font-semibold text-maroon">
          {formatINR(price)} <span className="text-[10px] font-normal text-neutral-600">{purity ? "incl. GST" : "incl. taxes"}</span>
        </p>
      </div>
    </Link>
  );
}
