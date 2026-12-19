import { Suspense } from "react";
import { Catalog } from "@/components/Catalog";
import { Hero } from "@/components/home/Hero";
import { TrustStrip } from "@/components/home/TrustStrip";
import { CategoryCards } from "@/components/home/CategoryCards";
import { Featured } from "@/components/home/Featured";

function GridSkeleton({ n = 8 }: { n?: number }) {
  return (
    <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4" aria-busy="true">
      {Array.from({ length: n }, (_, i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-xl bg-ivory" />)}
    </div>
  );
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <>
      <Hero />
      <TrustStrip />
      <Suspense fallback={<div className="mt-12 h-64 animate-pulse rounded-2xl bg-ivory" aria-hidden />}>
        <CategoryCards />
      </Suspense>
      <Suspense fallback={<GridSkeleton />}>
        <Featured />
      </Suspense>
      <section id="catalog" aria-labelledby="catalog-title" className="scroll-mt-28 pt-14">
        <h2 id="catalog-title" className="mb-4 font-serif text-2xl text-maroon sm:text-3xl">The collection</h2>
        <Suspense fallback={<GridSkeleton />}>
          <Catalog searchParams={searchParams} />
        </Suspense>
      </section>
    </>
  );
}
