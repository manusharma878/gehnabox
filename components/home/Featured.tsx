import Link from "next/link";
import { ProductCard } from "@/components/ProductCard";
import { getFeatured } from "@/lib/catalog";

export async function Featured() {
  const items = await getFeatured(8);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="featured" className="pt-12">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 id="featured" className="font-serif text-2xl text-maroon sm:text-3xl">Featured collection</h2>
          <p className="mt-1 text-sm text-neutral-600">Prices follow today&apos;s gold and silver rates.</p>
        </div>
        <Link href="/#catalog" className="shrink-0 text-sm text-maroon underline">View all</Link>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
        {items.map((item) => <ProductCard key={item.product.id} item={item} />)}
      </div>
    </section>
  );
}
