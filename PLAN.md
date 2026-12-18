# Build Plan — GehnaBox

1. **Project & Repo Setup:** Initialize Next.js App Router + Tailwind + Supabase client + GitHub repo; create `CLAUDE.md` and `PLAN.md` before building features.
2. **Database Schema & Seed:** Create tables (`profiles`, `metal_rates`, `products`, `ring_sizes`, `cart_items`, `orders`, `order_items`, `reviews`) and seed 25+ jewellery pieces across rings, earrings, necklaces, and bangles (`daily`, `party`, `wedding`; `gold`, `silver`, `fashion`) plus initial gold/silver rates.
3. **Auth, Catalog & Dynamic Pricing:** Build sign up / log in, product catalog with search/filter, product detail page with mandatory ring size selection, and live price calculation (`weight * rate + making_charge`).
4. **DB Cart, Fake Checkout & Immutable Orders:** Persist cart per user in Supabase, implement fake checkout (no real money) that decrements stock and snapshots purchase prices, and build order history.
5. **Admin Portal & Rate Updates:** Build `/admin` protected by `admin` role to add/edit products and update today's gold and silver rates, verifying live price updates and historical order immutability.
6. **High-Impact Extras:** Add role/order privacy guards, gift wrap (₹49) + 150-char gift message, purity certificate view per order, AI Occasion Stylist, and buyer reviews with AI "Customers say" summary (at 3+ reviews).
7. **Verification, Logs & Deployment:** Deploy to Vercel, test in an Incognito window, export clean Claude Code logs to `logs/` (with secrets stripped), and complete `README.md` with an 8–10 item Pass/Fail test list before 8:00 PM IST.
