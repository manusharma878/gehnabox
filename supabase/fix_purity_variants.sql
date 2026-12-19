-- Gives the older seed products (supabase/seed.sql) the same purity options as the newer ones,
-- so each piece is ONE card with 22K / 20K / 18K (gold) or 925 / 999 (silver) pills on its page.
-- Idempotent. Run in the Supabase SQL editor after seed_gehnabox.sql + migration_purity_pricing.sql.
begin;
update public.products
   set allowed_purities = array['22K', '20K', '18K'],
       default_purity   = coalesce(default_purity, '22K')
 where metal = 'gold' and allowed_purities is null;

update public.products
   set allowed_purities = array['925', '999'],
       default_purity   = coalesce(default_purity, '925')
 where metal = 'silver' and allowed_purities is null;
commit;
