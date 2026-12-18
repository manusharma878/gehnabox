# GehnaBox — LEAP AI Residency Evaluation 1

## Stack & Architecture
- **Framework:** Next.js (App Router) + TypeScript + Tailwind CSS
- **Database & Auth:** Supabase (PostgreSQL + Auth + Table Editor)
- **AI:** Google Gemini API (`GEMINI_API_KEY` server-side only)
- **Deployment:** Vercel (connected to public GitHub repo)

## Core Business Rules (Never Violate)
1. **Dynamic Pricing:** Every gold and silver item calculates live price as `(weight_grams * current_rate_per_gram) + making_charge`. Fashion jewelry uses its fixed price.
2. **Admin Rate Controls:** Admins update today's gold rate and silver rate in the database; all gold and silver catalog prices update immediately on next load/fetch.
3. **Ring Sizes & Stock:** Every ring has size-specific stock (`ring_sizes` table). A shopper **cannot** add a ring to the cart without selecting a size or if that size has `stock <= 0`.
4. **Order Price Snapshot:** When an order is placed, save the exact computed unit price and total inside `orders` / `order_items` so later gold/silver rate changes never alter past orders.
5. **Catalog Minimum:** Seed at least 25 products across rings, earrings, necklaces, and bangles, with `name`, `metal` (`gold` | `silver` | `fashion`), `weight` (grams), `purity`, `making_charge`, `image`, and `occasion` (`daily` | `party` | `wedding`).
6. **Roles & Access Control:** Users have `role` (`user` | `admin`) in `profiles`. Block non-admins from `/admin` and admin mutations; require auth for cart/checkout/orders; block users from viewing another user's order by ID.
7. **Security Hygiene:** Never commit `.env*`, API keys, passwords, or secrets to Git or session logs.
