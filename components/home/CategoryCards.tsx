import Link from "next/link";
import { SafeImage } from "@/components/SafeImage";
import { CATEGORY_IMAGE, getCategories } from "@/lib/catalog";

export async function CategoryCards() {
  const categories = (await getCategories()).slice(0, 8);
  if (categories.length === 0) return null;
  return (
    <section aria-labelledby="shop-by-category" className="pt-12">
      <h2 id="shop-by-category" className="font-serif text-2xl text-maroon sm:text-3xl">Shop by category</h2>
      <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {categories.map((c) => (
          <li key={c.name}>
            <Link
              href={`/?category=${encodeURIComponent(c.name)}#catalog`}
              className="group relative block aspect-[4/5] overflow-hidden rounded-2xl bg-ivory focus-visible:outline-2 focus-visible:outline-maroon"
            >
              <SafeImage
                src={CATEGORY_IMAGE[c.name]} alt="" fill sizes="(min-width:640px) 25vw, 50vw"
                fallback="/placeholders/necklace.svg"
                className="object-cover transition duration-300 group-hover:scale-105"
              />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 pt-10 text-white">
                <span className="block font-serif text-lg leading-tight">{c.name}</span>
                <span className="text-xs text-white/80">{c.count} piece{c.count === 1 ? "" : "s"}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
