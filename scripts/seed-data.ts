// Single source of truth for the catalogue seed. `generate-seed.ts` turns this
// into supabase/seed.sql. Types are inlined so the script runs under plain Node.

type Metal = "gold" | "silver" | "fashion";
type Category = "ring" | "earring" | "necklace" | "bangle" | "bracelet" | "set";
type Occasion = "daily" | "party" | "wedding";

export interface SeedProduct {
  slug: string;
  name: string;
  description: string;
  category: Category;
  metal: Metal;
  weight_grams: number;
  purity: string;
  making_charge: number; // INR
  fixed_price?: number; // INR, fashion only
  occasion: Occasion;
  stock: number; // non-rings only; rings get per-size stock below
}

// Starting rates in INR per gram (editable by admins). Gold rate applies to
// 22K jewellery; silver rate to 925 sterling.
export const SEED_RATES = { gold: 11800, silver: 175 } as const;

export const RING_SIZES = [10, 12, 14, 16, 18, 20, 22] as const;

const g = (
  slug: string, name: string, category: Category, weight_grams: number,
  making_charge: number, occasion: Occasion, stock: number, description: string,
  purity = "22K",
): SeedProduct => ({ slug, name, description, category, metal: "gold", weight_grams, purity, making_charge, occasion, stock });

const s = (
  slug: string, name: string, category: Category, weight_grams: number,
  making_charge: number, occasion: Occasion, stock: number, description: string,
): SeedProduct => ({ slug, name, description, category, metal: "silver", weight_grams, purity: "925 Sterling", making_charge, occasion, stock });

const f = (
  slug: string, name: string, category: Category, weight_grams: number,
  fixed_price: number, occasion: Occasion, stock: number, description: string,
  purity = "Gold-plated brass",
): SeedProduct => ({ slug, name, description, category, metal: "fashion", weight_grams, purity, making_charge: 0, fixed_price, occasion, stock });

export const PRODUCTS: SeedProduct[] = [
  // ---- Rings (stock is per size) ----
  g("gold-solitaire-band", "Gold Solitaire Band", "ring", 3.2, 4200, "daily", 0, "Slim 22K band with a polished finish for everyday wear."),
  g("gold-floral-cocktail-ring", "Floral Cocktail Ring", "ring", 5.8, 7500, "party", 0, "Statement 22K ring with a hand-carved floral crown."),
  g("gold-bridal-polki-ring", "Bridal Polki Ring", "ring", 7.4, 11000, "wedding", 0, "Traditional polki-style bridal ring in 22K gold."),
  g("gold-initial-signet-ring", "Classic Signet Ring", "ring", 4.6, 5200, "daily", 0, "Flat-top signet in 22K gold, engrave-ready."),
  s("silver-twist-ring", "Silver Twist Ring", "ring", 4.1, 650, "daily", 0, "Rope-twist 925 silver band, light and comfortable."),
  s("silver-moonstone-ring", "Silver Moonstone Ring", "ring", 5.3, 900, "party", 0, "Oval moonstone set in oxidised 925 silver."),
  f("fashion-crystal-stack-ring", "Crystal Stack Ring", "ring", 2.4, 799, "party", 0, "Gold-tone ring with a row of cubic zirconia."),

  // ---- Earrings ----
  g("gold-jhumka-classic", "Classic Gold Jhumka", "earring", 8.6, 9800, "wedding", 12, "Dome jhumkas with pearl drops, 22K gold."),
  g("gold-stud-flower", "Flower Gold Studs", "earring", 2.1, 2600, "daily", 25, "Petite 22K flower studs for daily wear."),
  g("gold-chandbali", "Gold Chandbali", "earring", 10.2, 12500, "wedding", 8, "Crescent chandbalis with filigree work."),
  g("gold-hoop-medium", "Medium Gold Hoops", "earring", 4.4, 4800, "party", 15, "Hollow-tube 22K hoops, lightweight and bold."),
  s("silver-oxidised-jhumka", "Oxidised Silver Jhumka", "earring", 9.5, 1100, "party", 18, "Tribal oxidised jhumkas in 925 silver."),
  s("silver-dainty-studs", "Dainty Silver Studs", "earring", 1.8, 350, "daily", 40, "Minimal round studs, hypoallergenic 925 silver."),
  f("fashion-pearl-drop-earrings", "Pearl Drop Earrings", "earring", 5.0, 1299, "party", 30, "Faux-pearl drops on gold-tone hooks."),

  // ---- Necklaces ----
  g("gold-temple-necklace", "Temple Necklace", "necklace", 28.5, 34000, "wedding", 4, "Temple-motif 22K gold necklace with Lakshmi pendant."),
  g("gold-rope-chain-18", "Rope Chain 18\"", "necklace", 12.0, 9600, "daily", 10, "Classic 22K rope chain, 18 inches."),
  g("gold-mangalsutra-modern", "Modern Mangalsutra", "necklace", 9.8, 11800, "wedding", 7, "Contemporary mangalsutra with black beads and 22K pendant."),
  g("gold-layered-choker", "Layered Gold Choker", "necklace", 16.4, 19500, "party", 5, "Three-layer choker with a delicate drop pendant."),
  s("silver-coin-necklace", "Silver Coin Necklace", "necklace", 14.2, 1800, "daily", 14, "Coin-pendant necklace on a 925 silver chain."),
  f("fashion-kundan-choker", "Kundan Choker", "necklace", 38.0, 2499, "wedding", 20, "Kundan-look choker with enamel back, adjustable dori."),

  // ---- Bangles ----
  g("gold-kada-plain", "Plain Gold Kada", "bangle", 22.0, 26000, "daily", 6, "Solid 22K kada with a high-polish finish."),
  g("gold-bridal-bangle-set", "Bridal Bangle (Pair)", "bangle", 36.0, 46000, "wedding", 3, "Pair of carved 22K bridal bangles."),
  g("gold-diamond-cut-bangle", "Diamond-Cut Bangle", "bangle", 15.5, 17500, "party", 8, "Faceted diamond-cut 22K bangle that catches the light."),
  s("silver-kada-engraved", "Engraved Silver Kada", "bangle", 32.0, 2400, "daily", 12, "Heavy engraved kada in 925 silver."),
  f("fashion-lac-bangles-set", "Lac Bangles Set of 12", "bangle", 60.0, 899, "wedding", 35, "Colourful lac-look bangles, set of twelve."),

  // ---- Bracelets ----
  g("gold-tennis-bracelet", "Gold Link Bracelet", "bracelet", 8.2, 9400, "party", 9, "Interlocking link 22K bracelet with a secure clasp."),
  g("gold-baby-bracelet", "Baby Gold Bracelet", "bracelet", 3.4, 3800, "daily", 11, "Lightweight 22K bracelet with safety clasp."),
  s("silver-charm-bracelet", "Silver Charm Bracelet", "bracelet", 11.0, 1400, "daily", 16, "Adjustable 925 silver bracelet with four charms."),
  f("fashion-evil-eye-bracelet", "Evil Eye Bracelet", "bracelet", 4.0, 549, "daily", 45, "Beaded evil-eye bracelet on adjustable cord.", "Alloy & glass"),

  // ---- Sets ----
  g("gold-bridal-necklace-set", "Bridal Necklace Set", "set", 42.0, 58000, "wedding", 2, "Necklace with matching earrings and maang tikka, 22K gold."),
  g("gold-pendant-set", "Pendant & Earring Set", "set", 11.5, 13800, "party", 6, "Teardrop pendant with matching studs, 22K gold."),
  s("silver-bridal-payal-set", "Silver Payal & Toe-Ring Set", "set", 48.0, 3200, "wedding", 9, "Pair of payals with matching toe rings, 925 silver."),
  f("fashion-rani-haar-set", "Rani Haar Set", "set", 75.0, 3499, "wedding", 15, "Long haar with matching jhumkas, gold-plated.", "Gold-plated brass"),
];
