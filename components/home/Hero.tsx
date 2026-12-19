import Link from "next/link";
import { SafeImage } from "@/components/SafeImage";

const photo = (id: string, w: number) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=80`;

export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="grid overflow-hidden rounded-3xl bg-ivory md:grid-cols-2">
      <div className="flex flex-col justify-center px-6 py-10 sm:px-10 md:py-14 lg:px-14">
        <p className="text-xs font-medium uppercase tracking-[0.3em] text-gold-dark">Gold · Silver · Fashion</p>
        <h1 id="hero-title" className="mt-4 font-serif text-4xl leading-tight text-maroon sm:text-5xl">
          Heirloom jewellery, priced honestly.
        </h1>
        <p className="mt-4 max-w-md text-neutral-700">
          Every piece is priced from its weight and today&apos;s metal rate, with the making charge and GST shown
          line by line. No hidden margins.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link href="/?metal=gold#catalog" className="rounded-full bg-maroon px-7 py-3 text-sm font-medium text-white hover:bg-maroon/90">
            Shop gold
          </Link>
          <Link href="/?metal=silver#catalog" className="rounded-full border border-maroon px-7 py-3 text-sm font-medium text-maroon hover:bg-maroon hover:text-white">
            Shop silver
          </Link>
        </div>
      </div>
      <div className="relative min-h-72 md:min-h-[26rem]">
        <SafeImage
          src={photo("1601121141461-9d6647bca1ed", 1000)} alt="Traditional gold temple jewellery with ruby accents"
          fill priority sizes="(min-width:768px) 50vw, 100vw" fallback="/placeholders/necklace.svg"
          className="object-cover"
        />
      </div>
    </section>
  );
}
