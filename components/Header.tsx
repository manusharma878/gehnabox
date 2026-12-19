"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";
import { RateTicker } from "@/components/RateTicker";
import { useHydrated } from "@/lib/use-hydrated";
import { OPEN_GEHNI_EVENT } from "@/components/ConciergeWidget";

export function Header() {
  const { user, profile, ready, isAdmin } = useAuth();
  const { count: cartCount } = useCart();
  const hydrated = useHydrated();
  const count = hydrated ? cartCount : 0;
  const path = usePathname();
  const link = (href: string) =>
    `hover:text-maroon ${path === href ? "font-medium text-maroon" : ""}`;

  return (
    <header className="print:hidden sticky top-0 z-20 border-b border-gold/20 bg-ivory/90 backdrop-blur">
      <RateTicker />
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Link href="/" className="font-serif text-2xl tracking-wide text-maroon">
          Gehna<span className="text-gold">Box</span>
        </Link>
        <nav aria-label="Main" className="flex items-center gap-3 text-sm sm:gap-5">
          <Link href="/#catalog" className={link("/")}>Shop</Link>
          <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_GEHNI_EVENT))}
            aria-label="Help: chat with Gehni, our jewellery concierge" title="Help: chat with Gehni"
            className="flex items-center gap-1 hover:text-maroon">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <circle cx="12" cy="12" r="9.5" /><path d="M9.2 9.3a2.9 2.9 0 0 1 5.6 1c0 1.9-2.8 2.4-2.8 4.2" /><circle cx="12" cy="17.6" r=".6" fill="currentColor" />
            </svg>
            Help
          </button>
          {hydrated && isAdmin && <Link href="/admin" className={link("/admin")}>Admin</Link>}
          <Link href="/cart" className={`${link("/cart")} flex items-center gap-1`} aria-label={`Cart, ${count} item${count === 1 ? "" : "s"}`}>
            Cart
            {count > 0 && <span className="rounded-full bg-maroon px-1.5 py-0.5 text-xs leading-none text-white">{count}</span>}
          </Link>
          {!ready || !hydrated ? (
            <span className="h-7 w-16 animate-pulse rounded-full bg-gold/10" aria-hidden />
          ) : user ? (
            <Link href="/account" className="max-w-24 truncate rounded-full border border-gold px-3 py-1 hover:bg-gold/10">
              {profile?.full_name?.split(" ")[0] || "Account"}
            </Link>
          ) : (
            <Link href="/login" className="rounded-full bg-maroon px-4 py-1.5 text-white hover:bg-maroon/90">Sign in</Link>
          )}
        </nav>
      </div>
    </header>
  );
}
