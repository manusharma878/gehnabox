# GehnaBox

Online jewellery store with **live gold and silver pricing**. Built for the LEAP AI Residency Evaluation 1.

**Live URL:** `https://<your-vercel-project>.vercel.app` _(placeholder — add after deploying)_

## Tech stack

- **Next.js** (App Router, TypeScript, Tailwind CSS)
- **Supabase** (PostgreSQL, Auth, Row Level Security)
- **Vercel** (hosting, connected to this GitHub repo)
- Google Gemini API is reserved for the later AI extras (`GEMINI_API_KEY`, server-side only)

## Setup

1. Create a Supabase project and put these in `.env.local` (never commit it):
   ```
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   GEMINI_API_KEY=...
   ```
2. In the Supabase SQL Editor run `supabase/schema.sql`, then `supabase/seed.sql`.
   (`npm run seed:generate` rebuilds `seed.sql` from `scripts/seed-data.ts`.)
3. Sign up in the app, then make yourself admin in the SQL Editor:
   `update profiles set role = 'admin' where id = '<your user id>';`
4. `npm install && npm run dev`, or `npm run build` for a production build.

## Pricing rule

- Gold / silver: `price = weight_grams × today's rate_per_gram + making_charge`, calculated on every page load from the `metal_rates` table.
- Fashion jewellery: fixed price.
- At checkout the database function `place_order` recomputes prices from the current rates and **saves them on the order**, so later rate changes never alter past orders.

## Database tables

| Table | Purpose |
| --- | --- |
| `profiles` | One row per user; `role` is `user` or `admin` (users cannot edit their own role) |
| `metal_rates` | Today's gold and silver rate per gram (edited by admins) |
| `products` | 33 seeded pieces: metal, weight, purity, making charge, image, occasion, category, stock |
| `ring_sizes` | Per-size stock for each ring |
| `cart_items` | Each user's cart (a trigger blocks rings without an in-stock size) |
| `orders` | Order header with price snapshot, gift wrap, gift message, rate snapshot |
| `order_items` | Per-line snapshot: name, purity, weight, rate, unit price, line total |
| `reviews` | Table created for the planned buyer-reviews feature (no UI yet) |

## Extras added

- Gift wrap (+₹49) with an optional gift message (max 150 characters), saved on the order
- Purity certificate page for every order (`/orders/<id>/certificate`, printable)
- Admin dashboard: products and stock (add / edit / delete, per-size ring stock), orders and status, gold/silver rates
- Atomic checkout in the database (stock locked and decremented, cart cleared in one transaction)
- Catalog filters (category, metal, occasion) and name search

## Access control

- Row Level Security on every table. Orders are created only by `place_order()`; clients cannot insert orders or prices directly.
- Users can read only their own orders and order items (by URL ID too); admins can read all.
- Only `role = 'admin'` can write products, ring sizes, metal rates, or order status.
- `/cart`, `/checkout`, `/account`, `/orders/*` redirect logged-out visitors to `/login`; `/admin` also blocks non-admins.
- Note: sessions are kept in the browser, so route guards run in the browser. The database rules above are what actually protect the data.

## Test checklist (fill in Pass / Fail after testing the deployed site)

| # | Test | Expected | Result |
| --- | --- | --- | --- |
| 1 | Open the catalog | 25+ items; filters by category, metal and occasion work; prices shown in ₹ | ☐ Pass ☐ Fail |
| 2 | In `/admin` → Metal rates, raise the gold rate, then reload the catalog | Every gold item's price rises; silver and fashion unchanged | ☐ Pass ☐ Fail |
| 3 | Open a ring and try Add to Cart without choosing a size | Button stays disabled ("Select a size") | ☐ Pass ☐ Fail |
| 4 | Pick a size that is out of stock (struck-through) | It cannot be selected / added | ☐ Pass ☐ Fail |
| 5 | Place an order, then change the gold rate in admin | The old order still shows the original prices and total | ☐ Pass ☐ Fail |
| 6 | Logged out, open `/cart`, `/checkout`, `/account` | Redirected to `/login` | ☐ Pass ☐ Fail |
| 7 | As user A, copy an order URL; open it as user B (or change the ID) | "Order not found"; no order data shown | ☐ Pass ☐ Fail |
| 8 | As a normal user, open `/admin` | "Access denied" | ☐ Pass ☐ Fail |
| 9 | Checkout with gift wrap and a message of 151+ characters | Input stops at 150; total includes ₹49; message appears on the order | ☐ Pass ☐ Fail |
| 10 | Open an order's Purity certificate | One certificate per item with metal, purity and weight | ☐ Pass ☐ Fail |

## Known limitations

- Checkout is a demo: no real payment is taken.
- Cancelling an order does not return stock.
- Reviews, the AI Occasion Stylist and "Customers say" summary are not built yet.

## Live rate engine

`GET /api/update-rates` runs daily (03:30 UTC / 09:00 IST, see `vercel.json`). It fetches INR gold/silver per gram from metals-api.com, derives 22K/20K/18K (×0.916 / 0.833 / 0.750 of 24K) and 925 (×0.925/0.999 of 999), and updates `metal_rates`; a DB trigger mirrors 22K → `gold` and 925 → `silver`. Run `supabase/seed_gehnabox.sql` first.

Set in Vercel → Project → Environment Variables (never commit these):

| Variable | Purpose |
| --- | --- |
| `CRON_SECRET` | **Required.** Vercel Cron sends it as `Authorization: Bearer …`; the route returns 401/500 without it |
| `METALS_API_KEY` | Optional. Without it (or if the provider fails) existing rates are left unchanged |
| `SUPABASE_SERVICE_ROLE_KEY` | Needed to save fetched rates **and** by the Razorpay order/verify routes (server-only; bypasses RLS) |
| `CHECKOUT_ENABLED` | Real payments/orders are **off** unless this is exactly `true` (server-side). Unset = demo mode: checkout shows a "Demo Mode" notice and the Razorpay routes return 403 before touching the database or Razorpay |
| `RAZORPAY_KEY_ID` | Razorpay **Test Mode** key id (`rzp_test_…`); the order route returns it to the browser to open Checkout |
| `RAZORPAY_KEY_SECRET` | Razorpay Test Mode secret (server-only): creates orders and verifies the HMAC SHA-256 payment signature |

Test locally: `curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/update-rates`.
Admins can override any rate in `/admin` → Live metal rates; the next daily run replaces manual overrides.

## Payments (Razorpay, Test Mode)

1. Run `supabase/orders.sql` in the Supabase SQL editor (after `schema.sql`, `seed_gehnabox.sql`, `migration_purity_pricing.sql`).
2. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` / Vercel.
3. Flow: Cart → Checkout (shipping form) → `POST /api/razorpay/order` (server re-prices the cart from Supabase and creates the Razorpay order) → Razorpay Checkout → `POST /api/razorpay/verify` (HMAC SHA-256 check, order marked `paid`, cart cleared) → `/orders/[id]` confirmation with Order ID and price breakup.
4. Test card: `4111 1111 1111 1111`, any future expiry, any CVV.
