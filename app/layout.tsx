import type { Metadata } from "next";
import { Geist, Playfair_Display } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import { AuthProvider } from "@/lib/auth-context";
import { CartProvider } from "@/lib/cart-context";
import { Header } from "@/components/Header";
import { ConciergeWidget } from "@/components/ConciergeWidget";

const sans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const serif = Playfair_Display({ variable: "--font-serif", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "GehnaBox — Gold, Silver & Fashion Jewellery", template: "%s · GehnaBox" },
  description: "Shop gold, silver and fashion jewellery with live gold and silver rates.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <AuthProvider>
          <CartProvider>
            <Suspense fallback={<div className="h-16 border-b border-gold/20 bg-ivory" />}>
              <Header />
            </Suspense>
            <main className="mx-auto w-full max-w-6xl flex-1 overflow-x-hidden px-4 py-8">{children}</main>
            <footer className="print:hidden border-t border-gold/20 py-6 text-center text-sm text-neutral-500">
              © GehnaBox · Prices follow today&apos;s gold &amp; silver rates · Demo store, no real payments
            </footer>
            <Suspense fallback={null}><ConciergeWidget /></Suspense>
          </CartProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
