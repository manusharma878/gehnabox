-- =============================================================================
-- GehnaBox — purity-, size- and GST-aware pricing (cart + checkout)
-- Run in Supabase SQL Editor AFTER schema.sql, seed.sql and seed_gehnabox.sql.
-- Safe to run repeatedly.
--
-- Why: the product page lets shoppers pick purity (22K/20K/18K, 999/925) and a
-- size/length and shows a price with 3% GST. The cart and place_order() must
-- charge exactly that, so they are made aware of the same inputs here.
--
-- Price rule (identical to lib/pricing.ts; all amounts are whole rupees):
--   weight        = net weight scaled for the chosen size (see scaled_weight)
--   metal value   = round(weight * rate of the selected purity)
--   making        = round(weight * making_charge_per_gram)      (legacy items: flat making_charge)
--   stone         = round(stone_value)
--   subtotal      = metal + making + stone
--   GST           = round(subtotal * 3%),   unit price = subtotal + GST
--   fashion items keep their fixed price (GST-inclusive, no breakup).
-- Order rows snapshot weight, rate, making, stone, GST and unit price (rule 4).
-- =============================================================================

begin;

do $$ begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'metal_rates'
                   and column_name = 'metal' and data_type = 'text')
     or not exists (select 1 from information_schema.columns
                    where table_schema = 'public' and table_name = 'products'
                      and column_name = 'default_purity') then
    raise exception 'Run supabase/seed_gehnabox.sql first (karat rates / new product columns missing).';
  end if;
end $$;

-- ------------------------------------------------------------------ columns --
alter table public.products    add column if not exists base_size text;  -- size the listed net weight refers to
alter table public.cart_items  add column if not exists purity text,      -- null = product default
                               add column if not exists size_label text;  -- chain length / bangle size (not rings)
alter table public.order_items add column if not exists size_label text,
                               add column if not exists stone_value numeric(10, 2) not null default 0,
                               add column if not exists gst numeric(12, 2) not null default 0;

drop index if exists public.cart_items_unique_line;
create unique index if not exists cart_items_unique_line_v2 on public.cart_items (
  user_id, product_id,
  coalesce(ring_size_id, '00000000-0000-0000-0000-000000000000'),
  coalesce(purity, ''), coalesce(size_label, ''));

-- Which size each seeded product's net weight refers to (only fills blanks).
update public.products p set base_size = v.base_size
from (values
  ('gold-rope-chain-20in', '20 in'), ('gold-box-chain-18in', '18 in'),
  ('gold-twisted-band-ring', '14'), ('gold-ruby-cocktail-ring', '14'),
  ('gold-plain-kada', '2.6'), ('gold-filigree-bangles-pair', '2.6'),
  ('gold-traditional-mangalsutra', '20 in'), ('gold-short-mangalsutra', '18 in'),
  ('silver-curb-chain-20in', '20 in'), ('silver-box-chain-22in', '22 in'),
  ('silver-payal-anklets-pair', '10 in'), ('silver-oxidised-ghungroo-anklets', '10 in'),
  ('silver-oxidised-band-ring', '16')
) as v(slug, base_size)
where p.slug = v.slug and p.base_size is null;

-- ---------------------------------------------------------------- functions --
-- Net weight scaled to the chosen size:
--   ring sizes (integers): +/-2% per Indian size step
--   lengths ('18 in'):     proportional to length
--   bangles ('2.6'):       diameter = inches + soot/8, proportional to diameter
create or replace function public.scaled_weight(p_net numeric, p_base text, p_chosen text)
returns numeric language plpgsql immutable as $$
declare num numeric; den numeric;
begin
  if p_base is null or p_chosen is null or p_base = p_chosen then return round(p_net, 3); end if;
  if p_base ~ '^\d+ in$' and p_chosen ~ '^\d+ in$' then
    num := split_part(p_chosen, ' ', 1)::numeric;  den := split_part(p_base, ' ', 1)::numeric;
  elsif p_base ~ '^\d+\.\d+$' and p_chosen ~ '^\d+\.\d+$' then
    num := split_part(p_chosen, '.', 1)::numeric * 8 + split_part(p_chosen, '.', 2)::numeric;
    den := split_part(p_base, '.', 1)::numeric * 8 + split_part(p_base, '.', 2)::numeric;
  elsif p_base ~ '^\d+$' and p_chosen ~ '^\d+$' then
    num := greatest(50, 100 + 2 * (p_chosen::int - p_base::int));  den := 100;
  else
    return round(p_net, 3);
  end if;
  return round(p_net * num / den, 3);
end $$;

-- INR/gram for a metal + purity code ('22K', '999', ...). Falls back to the legacy
-- storefront row ('gold'/'silver') only for the product's own default purity.
create or replace function public.purity_rate(p_metal text, p_purity text, p_default text)
returns numeric language sql stable as $$
  select coalesce(
    (select rate_per_gram from public.metal_rates
      where metal = case when p_metal = 'gold' then 'gold_' || lower(p_purity) else 'silver_' || p_purity end),
    (select rate_per_gram from public.metal_rates where metal = p_metal and p_purity = p_default));
$$;

create or replace function public.purity_label(p_metal text, p_code text)
returns text language sql immutable as $$
  select case when p_metal = 'silver' and p_code = '999' then '999 Fine Silver'
              when p_metal = 'silver' and p_code = '925' then '925 Sterling'
              else p_code end;
$$;

-- ------------------------------------------------------ cart validation (3) --
create or replace function public.validate_cart_item()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  p record;
  def text;
  size_stock integer;
  size_product uuid;
begin
  select * into p from public.products where id = new.product_id;
  if not found then raise exception 'Product not found'; end if;

  def := coalesce(p.default_purity, case when p.metal = 'gold' then p.purity else left(p.purity, 3) end);
  if p.metal = 'fashion' then
    if new.purity is not null then raise exception 'Purity does not apply to this item'; end if;
  elsif new.purity is not null
        and not (new.purity = any (coalesce(p.allowed_purities, array[def]))) then
    raise exception 'Purity % is not available for this item', new.purity;
  end if;

  if p.category = 'ring' then
    if new.ring_size_id is null then
      raise exception 'Select a ring size before adding to cart';
    end if;
    if new.size_label is not null then raise exception 'Use a ring size, not a size label, for rings'; end if;
    select stock, product_id into size_stock, size_product
      from public.ring_sizes where id = new.ring_size_id;
    if size_product is distinct from new.product_id then
      raise exception 'Ring size does not belong to this product';
    end if;
    if size_stock <= 0 then
      raise exception 'Selected ring size is out of stock';
    end if;
    if new.quantity > size_stock then
      raise exception 'Only % left in this size', size_stock;
    end if;
  else
    if new.ring_size_id is not null then
      raise exception 'Ring size is only valid for rings';
    end if;
    if new.size_label is not null and not (new.size_label = any (p.sizes)) then
      raise exception 'Size % is not available for this item', new.size_label;
    end if;
  end if;
  return new;
end $$;

-- ------------------------------------------------------------- checkout (4) --
create or replace function public.place_order(
  p_gift_wrap boolean default false,
  p_gift_message text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  gold numeric;
  silver numeric;
  r record;
  rs record;
  ring_sz integer;
  size_txt text;
  pcode text;
  def text;
  w numeric;
  rate numeric;
  metal_val numeric;
  mk numeric;
  stone numeric;
  sub_unit numeric;
  gst_unit numeric;
  unit numeric;
  new_order uuid;
  sub numeric := 0;
  fee numeric := case when p_gift_wrap then 49 else 0 end;
  n integer := 0;
begin
  if uid is null then raise exception 'Please sign in to place an order'; end if;
  if p_gift_message is not null and char_length(p_gift_message) > 150 then
    raise exception 'Gift message must be 150 characters or fewer';
  end if;

  select rate_per_gram into gold from metal_rates where metal = 'gold';
  select rate_per_gram into silver from metal_rates where metal = 'silver';

  insert into orders (user_id, subtotal, total, gift_wrap, gift_wrap_fee, gift_message,
                      gold_rate_snapshot, silver_rate_snapshot)
  values (uid, 0, 0, p_gift_wrap, fee,
          case when p_gift_wrap then nullif(trim(p_gift_message), '') end, gold, silver)
  returning id into new_order;

  for r in
    select c.quantity, c.ring_size_id, c.purity as c_purity, c.size_label as c_size,
           p.id as pid, p.name, p.category, p.metal, p.purity, p.weight_grams, p.making_charge,
           p.fixed_price, p.stock, p.is_active, p.default_purity, p.net_weight_grams,
           p.making_charge_per_gram, p.stone_value, p.base_size
    from cart_items c join products p on p.id = c.product_id
    where c.user_id = uid
    order by c.created_at
    for update of p
  loop
    ring_sz := null;
    size_txt := null;
    if not r.is_active then raise exception '% is no longer available', r.name; end if;

    if r.category = 'ring' then
      select * into rs from ring_sizes where id = r.ring_size_id and product_id = r.pid for update;
      if not found then raise exception 'Select a size for %', r.name; end if;
      if rs.stock < r.quantity then
        raise exception 'Only % left of % in size %', rs.stock, r.name, rs.size;
      end if;
      update ring_sizes set stock = stock - r.quantity where id = rs.id;
      ring_sz := rs.size;
      size_txt := rs.size::text;
    else
      if r.stock < r.quantity then
        raise exception 'Only % left of %', r.stock, r.name;
      end if;
      update products set stock = stock - r.quantity where id = r.pid;
      size_txt := coalesce(r.c_size, r.base_size);
    end if;

    if r.metal = 'fashion' then
      w := r.weight_grams; rate := null; mk := 0; stone := 0; gst_unit := 0;
      unit := r.fixed_price;
      pcode := r.purity;
    else
      def := coalesce(r.default_purity, case when r.metal = 'gold' then r.purity else left(r.purity, 3) end);
      pcode := coalesce(r.c_purity, def);
      w := scaled_weight(coalesce(r.net_weight_grams, r.weight_grams), r.base_size, size_txt);
      rate := purity_rate(r.metal::text, pcode, def);
      if rate is null then raise exception 'No % rate configured for purity %', r.metal, pcode; end if;
      metal_val := round(w * rate, 0);
      if r.making_charge_per_gram is not null then
        mk := round(w * r.making_charge_per_gram, 0);
        stone := round(coalesce(r.stone_value, 0), 0);
      else
        mk := round(r.making_charge, 0);   -- legacy flat making charge
        stone := 0;
      end if;
      sub_unit := metal_val + mk + stone;
      gst_unit := round(sub_unit * 0.03, 0);
      unit := sub_unit + gst_unit;
      pcode := purity_label(r.metal::text, pcode);
    end if;

    insert into order_items (order_id, product_id, product_name, metal, purity, weight_grams,
                             making_charge, rate_per_gram, ring_size, quantity, unit_price, line_total,
                             size_label, stone_value, gst)
    values (new_order, r.pid, r.name, r.metal, pcode, w, mk, rate,
            ring_sz, r.quantity, unit, unit * r.quantity,
            case when ring_sz is null then size_txt end, stone, gst_unit);
    sub := sub + unit * r.quantity;
    n := n + 1;
  end loop;

  if n = 0 then raise exception 'Your cart is empty'; end if;

  update orders set subtotal = sub, total = sub + fee where id = new_order;
  delete from cart_items where user_id = uid;
  return new_order;
end $$;

revoke all on function public.place_order(boolean, text) from public, anon;
grant execute on function public.place_order(boolean, text) to authenticated;

commit;
