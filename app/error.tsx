"use client";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="py-16 text-center">
      <h1 className="font-serif text-3xl text-maroon">Something went wrong</h1>
      <p className="mx-auto mt-2 max-w-md text-neutral-600">
        We couldn&apos;t load this page. If you just set up the project, make sure the Supabase schema and seed have been run.
      </p>
      {process.env.NODE_ENV !== "production" && <p className="mt-2 text-xs text-neutral-400">{error.message}</p>}
      <button onClick={reset} className="mt-5 rounded-full bg-maroon px-8 py-2.5 text-white">Try again</button>
    </div>
  );
}
