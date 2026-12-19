-- =============================================================================
-- GehnaBox — karat-aware rates + extended jewellery catalogue
-- Run in: Supabase Dashboard -> SQL Editor.  Safe to run repeatedly.
-- Prerequisite: supabase/schema.sql has been run (this file extends it).
--
-- What it does
--   1. metal_rates : widens `metal` to text, adds `label`, adds gold_24k/22k/20k/18k
--                    and silver_999/925 rows. The legacy 'gold' and 'silver' rows are
--                    KEPT (place_order() and the storefront read them) and are kept in
--                    sync with gold_22k / silver_925 by a trigger.
--   2. products    : adds the new columns WITHOUT touching existing ones.
--   3. seeds 18 products (12 gold, 6 silver) + ring_sizes for the 3 rings.
--
-- Design notes (why it is not a literal 1:1 of the request)
--   * products.category is an existing ENUM (ring/earring/necklace/bangle/bracelet/set)
--     used by the app. Enum values added in a transaction can't be used in the same
--     transaction, so the new categories live in `shop_category` (Chains, Rings, ...)
--     and the legacy `category` gets the nearest legacy value.
--   * products.metal (enum, incl. 'fashion') stays; `metal_type` (gold|silver) is new.
--   * Legacy NOT NULL columns are filled from the new ones so existing pages work:
--       weight_grams = net_weight_grams
--       making_charge = making_charge_per_gram * net_weight_grams + stone_value
--       image = image_url,  purity = default_purity text.
--     => live price (weight * rate + making_charge) stays correct for 22K / 925 items.
--   * Rings must keep products.stock = 0 (constraint rings_use_size_stock); their
--     stock lives in ring_sizes, seeded below.
-- Rates are indicative INR/gram estimates — admins can change them from /admin.
-- =============================================================================

begin;

do $$ begin
  if to_regclass('public.products') is null or to_regclass('public.metal_rates') is null then
    raise exception 'Run supabase/schema.sql first (products / metal_rates not found).';
  end if;
end $$;

-- ------------------------------------------------------------ 1. metal_rates --
-- Widen metal enum -> text so karat/purity keys fit. Drops only the old
-- "metal in (gold, silver)" check (not the rate_per_gram > 0 check).
do $$
declare c record;
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'metal_rates'
      and column_name = 'metal' and udt_name = 'metal_type'
  ) then
    for c in
      select conname from pg_constraint
      where conrelid = 'public.metal_rates'::regclass and contype = 'c'
        and pg_get_constraintdef(oid) !~ 'rate_per_gram'
    loop
      execute format('alter table public.metal_rates drop constraint %I', c.conname);
    end loop;
    alter table public.metal_rates alter column metal type text using metal::text;
  end if;
end $$;

alter table public.metal_rates add column if not exists label text;

do $$ begin
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.metal_rates'::regclass and conname = 'metal_rates_known_metal') then
    alter table public.metal_rates add constraint metal_rates_known_metal check (metal in (
      'gold', 'silver',  -- legacy keys used by the storefront / place_order()
      'gold_24k', 'gold_22k', 'gold_20k', 'gold_18k', 'silver_999', 'silver_925'));
  end if;
end $$;

-- Keep legacy keys and karat keys equal so there is a single live rate:
--   gold <-> gold_22k, silver <-> silver_925. (No-op update stops the recursion.)
create or replace function public.sync_legacy_metal_rates()
returns trigger language plpgsql as $$
declare partner text;
begin
  partner := case new.metal
    when 'gold' then 'gold_22k'   when 'gold_22k'   then 'gold'
    when 'silver' then 'silver_925' when 'silver_925' then 'silver'
  end;
  if partner is not null then
    update public.metal_rates
       set rate_per_gram = new.rate_per_gram, updated_at = now(), updated_by = new.updated_by
     where metal = partner and rate_per_gram is distinct from new.rate_per_gram;
  end if;
  return null;
end $$;

drop trigger if exists metal_rates_sync on public.metal_rates;
create trigger metal_rates_sync
  after insert or update of rate_per_gram on public.metal_rates
  for each row execute function public.sync_legacy_metal_rates();

-- Legacy rows first (same values as seed.sql; never overwrites admin edits).
insert into public.metal_rates (metal, rate_per_gram) values ('gold', 11800), ('silver', 175)
on conflict (metal) do nothing;

update public.metal_rates set label = 'Gold (storefront rate, = 22K)'    where metal = 'gold'   and label is null;
update public.metal_rates set label = 'Silver (storefront rate, = 925)' where metal = 'silver' and label is null;

-- Karat / purity rates, derived from the current gold & silver rates so they are
-- consistent with whatever the admin has set (22K = gold, 925 = silver).
with base as (
  select coalesce((select rate_per_gram from public.metal_rates where metal = 'gold'),   11800) as g,
         coalesce((select rate_per_gram from public.metal_rates where metal = 'silver'),   175) as s
)
insert into public.metal_rates (metal, label, rate_per_gram)
select v.metal, v.label, v.rate
from base, lateral (values
  ('gold_24k',   'Gold 24K (99.9% pure)',        round(base.g * 24 / 22)),
  ('gold_22k',   'Gold 22K (91.6% / BIS 916)',   round(base.g)),
  ('gold_20k',   'Gold 20K (83.3%)',             round(base.g * 20 / 22)),
  ('gold_18k',   'Gold 18K (75.0% / BIS 750)',   round(base.g * 18 / 22)),
  ('silver_999', 'Silver 999 (fine silver)',     round(base.s / 0.925)),
  ('silver_925', 'Silver 925 (sterling)',        round(base.s))
) as v(metal, label, rate)
on conflict (metal) do nothing;

-- -------------------------------------------------------------- 2. products --
alter table public.products
  add column if not exists shop_category          text,
  add column if not exists metal_type             text,
  add column if not exists allowed_purities       text[],
  add column if not exists default_purity         text,
  add column if not exists net_weight_grams       numeric(8, 3),
  add column if not exists making_charge_per_gram numeric(10, 2),
  add column if not exists stone_value            numeric(10, 2) not null default 0,
  add column if not exists sizes                  text[] not null default '{}',
  add column if not exists hallmark_certified     boolean not null default false,
  add column if not exists image_url              text,
  add column if not exists is_featured            boolean not null default false;

do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.products'::regclass and conname = 'products_shop_category_chk') then
    alter table public.products add constraint products_shop_category_chk check (
      shop_category is null or shop_category in
        ('Chains', 'Rings', 'Bangles', 'Earrings', 'Pendants', 'Mangalsutra', 'Anklets', 'Coins'));
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.products'::regclass and conname = 'products_metal_type_chk') then
    alter table public.products add constraint products_metal_type_chk check (
      metal_type is null or metal_type in ('gold', 'silver'));
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.products'::regclass and conname = 'products_purities_chk') then
    alter table public.products add constraint products_purities_chk check (
      allowed_purities is null
      or (metal_type = 'gold'   and allowed_purities <@ array['22K', '20K', '18K'])
      or (metal_type = 'silver' and allowed_purities <@ array['999', '925']));
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.products'::regclass and conname = 'products_default_purity_chk') then
    alter table public.products add constraint products_default_purity_chk check (
      default_purity is null or allowed_purities is null or default_purity = any (allowed_purities));
  end if;
end $$;

create index if not exists products_shop_category_idx on public.products (shop_category);
create index if not exists products_featured_idx on public.products (is_featured) where is_featured;

-- --------------------------------------------------------------- 3. products --
with seed (slug, name, shop_category, metal_type, default_purity, net_weight_grams,
           making_charge_per_gram, stone_value, sizes, hallmark_certified, stock,
           image_url, description, is_featured, occasion) as (values
  -- ---- GOLD (12) -----------------------------------------------------------
  ('gold-rope-chain-20in', '22K Gold Rope Chain 20"', 'Chains', 'gold', '22K', 12.000, 650, 0,
   '{"18 in","20 in","22 in"}'::text[], true, 10,
   'https://images.unsplash.com/photo-1602173574767-37ac01994b2a?auto=format&fit=crop&w=800&q=80',
   'Classic hand-finished rope chain in BIS-hallmarked 22K gold with a sturdy lobster clasp. Layers well and is strong enough for everyday wear.', true, 'daily'),
  ('gold-box-chain-18in', '22K Gold Box Chain 18"', 'Chains', 'gold', '22K', 8.500, 700, 0,
   '{"16 in","18 in","20 in"}'::text[], true, 14,
   'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=800&q=80',
   'Fine square-link box chain in 22K gold. Light enough for daily wear, yet strong enough to carry a pendant.', false, 'daily'),
  ('gold-twisted-band-ring', '22K Gold Twisted Band Ring', 'Rings', 'gold', '22K', 4.200, 900, 0,
   '{10,12,14,16,18,20,22}'::text[], true, 0,
   'https://images.unsplash.com/photo-1617038220319-276d3cfab638?auto=format&fit=crop&w=800&q=80',
   'Rope-twist band ring in 22K gold with a high-polish finish. Comfortable to wear and easy to stack with other bands.', false, 'daily'),
  ('gold-ruby-cocktail-ring', '22K Gold Ruby Cocktail Ring', 'Rings', 'gold', '22K', 6.100, 950, 4500,
   '{10,12,14,16,18,20,22}'::text[], true, 0,
   'https://images.unsplash.com/photo-1603561591411-07134e71a2a9?auto=format&fit=crop&w=800&q=80',
   'Statement ring set with a natural ruby in a halo of fine gold work. Stone value is included in the making charge.', true, 'party'),
  ('gold-plain-kada', '22K Gold Plain Kada', 'Bangles', 'gold', '22K', 20.000, 600, 0,
   '{"2.4","2.6","2.8"}'::text[], true, 6,
   'https://images.unsplash.com/photo-1596944924616-7b38e7cfac36?auto=format&fit=crop&w=800&q=80',
   'Solid, high-polish kada in 22K gold. A timeless piece for daily wear that doubles as a gift for festivals.', false, 'daily'),
  ('gold-filigree-bangles-pair', '22K Gold Filigree Bangles (Pair)', 'Bangles', 'gold', '22K', 28.000, 850, 0,
   '{"2.4","2.6","2.8","2.10"}'::text[], true, 5,
   'https://images.unsplash.com/photo-1611591437281-460bfbe1220a?auto=format&fit=crop&w=800&q=80',
   'Pair of bangles in intricate filigree jaali work inspired by Rajasthani craftsmanship. Made for weddings and festive occasions.', true, 'wedding'),
  ('gold-temple-jhumka-earrings', '22K Gold Temple Jhumka Earrings', 'Earrings', 'gold', '22K', 9.200, 1050, 1200,
   '{}'::text[], true, 12,
   'https://images.unsplash.com/photo-1601121141461-9d6647bca1ed?auto=format&fit=crop&w=800&q=80',
   'Dome jhumkas in temple-style craftsmanship with ruby-red accents and pearl drops. Stone value is included in the making charge.', true, 'wedding'),
  ('gold-hoop-earrings', '22K Gold Hoop Earrings', 'Earrings', 'gold', '22K', 3.800, 800, 0,
   '{}'::text[], true, 20,
   'https://images.unsplash.com/photo-1584302179602-e4c3d3fd629d?auto=format&fit=crop&w=800&q=80',
   'Lightweight hollow-tube hoops in 22K gold with a mirror finish and secure snap closure. Everyday elegance.', false, 'daily'),
  ('gold-om-pendant', '22K Gold Om Pendant', 'Pendants', 'gold', '22K', 3.500, 850, 0,
   '{}'::text[], true, 18,
   'https://images.unsplash.com/photo-1506630448388-4e683c67ddb0?auto=format&fit=crop&w=800&q=80',
   'Auspicious Om pendant in 22K gold with a fine matte and polish finish. Sold without chain.', false, 'daily'),
  ('gold-leaf-pendant', '22K Gold Leaf Pendant', 'Pendants', 'gold', '22K', 2.800, 900, 0,
   '{}'::text[], true, 22,
   'https://images.unsplash.com/photo-1620656798579-1984d9e87df7?auto=format&fit=crop&w=800&q=80',
   'Delicate leaf-shaped pendant in 22K gold with textured veining. Pairs beautifully with a thin chain. Sold without chain.', false, 'party'),
  ('gold-traditional-mangalsutra', '22K Gold Traditional Mangalsutra', 'Mangalsutra', 'gold', '22K', 16.000, 780, 0,
   '{"18 in","20 in","24 in"}'::text[], true, 7,
   'https://images.unsplash.com/photo-1601121141461-9d6647bca1ed?auto=format&fit=crop&w=800&q=80',
   'Traditional two-line black-bead mangalsutra with a hand-crafted gold vati pendant. A bridal essential.', true, 'wedding'),
  ('gold-short-mangalsutra', '22K Gold Short Mangalsutra (Daily Wear)', 'Mangalsutra', 'gold', '22K', 7.500, 820, 0,
   '{"16 in","18 in"}'::text[], true, 11,
   'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=800&q=80',
   'Short, lightweight mangalsutra with fine black beads and a small gold motif. Designed for daily and office wear.', false, 'daily'),

  -- ---- SILVER (6) ----------------------------------------------------------
  ('silver-curb-chain-20in', '925 Silver Curb Chain 20"', 'Chains', 'silver', '925', 18.000, 45, 0,
   '{"18 in","20 in","22 in","24 in"}'::text[], true, 25,
   'https://images.unsplash.com/photo-1588444837495-c6cfeb53f32d?auto=format&fit=crop&w=800&q=80',
   'Bold curb-link chain in 925 sterling silver, rhodium-polished to resist tarnish. Unisex and everyday ready.', false, 'daily'),
  ('silver-box-chain-22in', '925 Silver Box Chain 22"', 'Chains', 'silver', '925', 14.500, 40, 0,
   '{"20 in","22 in"}'::text[], true, 30,
   'https://images.unsplash.com/photo-1588444837495-c6cfeb53f32d?auto=format&fit=crop&w=800&q=80',
   'Sleek box chain in 925 sterling silver with a lobster clasp. A clean base for pendants.', false, 'daily'),
  ('silver-payal-anklets-pair', '925 Silver Payal Anklets (Pair)', 'Anklets', 'silver', '925', 42.000, 55, 0,
   '{"9 in","10 in","11 in"}'::text[], true, 15,
   'https://images.unsplash.com/photo-1619119069152-a2b331eb392a?auto=format&fit=crop&w=800&q=80',
   'Traditional pair of payals with delicate ghungroo bells and a screw-lock closure. Sold as a pair.', true, 'wedding'),
  ('silver-oxidised-ghungroo-anklets', 'Oxidised Silver Ghungroo Anklets (Pair)', 'Anklets', 'silver', '925', 36.000, 60, 0,
   '{"9 in","10 in"}'::text[], false, 20,
   'https://images.unsplash.com/photo-1573408301185-9146fe634ad0?auto=format&fit=crop&w=800&q=80',
   'Oxidised 925 silver anklets with a tribal-inspired pattern and ghungroo bells. Sold as a pair.', false, 'party'),
  ('silver-oxidised-band-ring', '925 Silver Oxidised Band Ring', 'Rings', 'silver', '925', 5.500, 70, 0,
   '{10,12,14,16,18,20,22}'::text[], false, 0,
   'https://images.unsplash.com/photo-1605100804763-247f67b3557e?auto=format&fit=crop&w=800&q=80',
   'Wide oxidised band ring in 925 sterling silver with a hand-engraved pattern. Unisex fit.', false, 'daily'),
  ('silver-lakshmi-ganesh-coin-50g', '999 Silver Lakshmi-Ganesh Coin (50 g)', 'Coins', 'silver', '999', 50.000, 12, 0,
   '{}'::text[], true, 40,
   'https://images.unsplash.com/photo-1506630448388-4e683c67ddb0?auto=format&fit=crop&w=800&q=80',
   '50 g fine-silver (999) coin featuring Lakshmi and Ganesh. Packed in a sealed pouch with a purity card. Ideal for Diwali and shagun gifting.', true, 'wedding')
)
insert into public.products
  (slug, name, description, category, metal, weight_grams, purity, making_charge, fixed_price,
   image, occasion, stock,
   shop_category, metal_type, allowed_purities, default_purity, net_weight_grams,
   making_charge_per_gram, stone_value, sizes, hallmark_certified, image_url, is_featured)
select
  s.slug, s.name, s.description,
  (case s.shop_category
     when 'Rings' then 'ring' when 'Earrings' then 'earring' when 'Bangles' then 'bangle'
     when 'Anklets' then 'bracelet' when 'Coins' then 'set' else 'necklace' end)::product_category,
  s.metal_type::metal_type,
  s.net_weight_grams,
  case when s.metal_type = 'gold' then s.default_purity
       when s.default_purity = '999' then '999 Fine Silver'
       else '925 Sterling' end,
  round(s.making_charge_per_gram * s.net_weight_grams + s.stone_value, 2),
  null,
  s.image_url,
  s.occasion::occasion_type,
  case when s.shop_category = 'Rings' then 0 else s.stock end,   -- rings: stock lives in ring_sizes
  s.shop_category, s.metal_type,
  case when s.metal_type = 'gold' then array['22K', '20K', '18K'] else array['999', '925'] end,
  s.default_purity, s.net_weight_grams,
  s.making_charge_per_gram, s.stone_value, s.sizes, s.hallmark_certified, s.image_url, s.is_featured
from seed s
on conflict (slug) do nothing;

-- Size-specific stock for the three new rings (rule 3). 22 is out of stock on two
-- of them so the "cannot add an out-of-stock size" rule stays demonstrable.
insert into public.ring_sizes (product_id, size, stock)
select p.id, v.size, v.stock
from public.products p
join (values
  ('gold-twisted-band-ring', 10, 2), ('gold-twisted-band-ring', 12, 4), ('gold-twisted-band-ring', 14, 5),
  ('gold-twisted-band-ring', 16, 3), ('gold-twisted-band-ring', 18, 2), ('gold-twisted-band-ring', 20, 1),
  ('gold-twisted-band-ring', 22, 0),
  ('gold-ruby-cocktail-ring', 10, 1), ('gold-ruby-cocktail-ring', 12, 3), ('gold-ruby-cocktail-ring', 14, 4),
  ('gold-ruby-cocktail-ring', 16, 4), ('gold-ruby-cocktail-ring', 18, 2), ('gold-ruby-cocktail-ring', 20, 2),
  ('gold-ruby-cocktail-ring', 22, 0),
  ('silver-oxidised-band-ring', 10, 6), ('silver-oxidised-band-ring', 12, 8), ('silver-oxidised-band-ring', 14, 8),
  ('silver-oxidised-band-ring', 16, 6), ('silver-oxidised-band-ring', 18, 5), ('silver-oxidised-band-ring', 20, 3),
  ('silver-oxidised-band-ring', 22, 2)
) as v(slug, size, stock) on v.slug = p.slug
on conflict (product_id, size) do nothing;

commit;
