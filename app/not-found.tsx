import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="font-serif text-4xl text-maroon">Page not found</h1>
      <p className="mt-2 text-neutral-600">We couldn&apos;t find what you were looking for.</p>
      <Link href="/#catalog" className="mt-5 inline-block rounded-full bg-maroon px-8 py-2.5 text-white">Browse jewellery</Link>
    </div>
  );
}
