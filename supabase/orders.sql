-- =============================================================================
-- GehnaBox · Razorpay orders (idempotent; run AFTER schema.sql, seed_gehnabox.sql
-- and migration_purity_pricing.sql, in the Supabase SQL editor).
--
-- Extends the existing `orders` table (it already holds id, user_id, status,
-- created_at, ...) with the payment columns:
--
--   razorpay_order_id    Razorpay order created for this checkout (unique)
--   razorpay_payment_id  set only after the HMAC signature is verified
--   items                jsonb snapshot of every line (price breakup per unit)
--   total_amount         exact amount charged, in rupees (== total)
--   shipping_address     jsonb {name, phone, line1, line2, city, state, pincode}
--
-- Flow (all pricing happens in the database from live rates, never from the client):
--   1. /api/razorpay/order  -> create_pending_order()  status 'pending', stock reserved
--   2. Razorpay Checkout    -> customer pays
--   3. /api/razorpay/verify -> mark_order_paid()       status 'paid', cart cleared
--
-- The two functions are executable by the service role ONLY, so a browser can
-- neither create a priced order nor mark one paid. place_order() (the old demo
-- checkout that took no payment) is retired for the same reason.
-- =============================================================================

begin;

do $$
begin
  if to_regclass('public.orders') is null or to_regprocedure('public.scaled_weight(numeric,text,text)') is null then
    raise exception 'Run schema.sql, seed_gehnabox.sql and migration_purity_pricing.sql first';
  end if;
end $$;

-- ---------------------------------------------------------------- columns ----
alter type order_status add value if not exists 'pending';
alter type order_status add value if not exists 'paid';

alter table public.orders add column if not exists razorpay_order_id   text;
alter table public.orders add column if not exists razorpay_payment_id text;
alter table public.orders add column if not exists items               jsonb not null default '[]'::jsonb;
alter table public.orders add column if not exists total_amount        numeric(12, 2);
alter table public.orders add column if not exists shipping_address    jsonb;

create unique index if not exists orders_razorpay_order_uidx   on public.orders (razorpay_order_id)   where razorpay_order_id   is not null;
create unique index if not exists orders_razorpay_payment_uidx on public.orders (razorpay_payment_id) where razorpay_payment_id is not null;

-- Existing orders: total_amount mirrors total.
update public.orders set total_amount = total where total_amount is null;

-- ------------------------------------------------------- release a pending ----
-- Gives reserved stock back and removes the unpaid order. Called when a shopper
-- starts a new checkout, when Razorpay order creation fails, and for abandoned
-- checkouts older than 30 minutes.
create or replace function public.release_pending_orders(p_user uuid default null, p_order uuid default null)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  o record;
  it record;
  n integer := 0;
begin
  for o in
    select id from orders
    where status = 'pending'
      and (   (p_order is not null and id = p_order and user_id = p_user)
           or (p_order is null and p_user is not null and user_id = p_user)
           or created_at < now() - interval '30 minutes')
    for update skip locked
  loop
    for it in select product_id, ring_size, quantity from order_items where order_id = o.id loop
      if it.product_id is null then continue; end if;
      if it.ring_size is not null then
        update ring_sizes set stock = stock + it.quantity where product_id = it.product_id and size = it.ring_size;
      else
        update products set stock = stock + it.quantity where id = it.product_id;
      end if;
    end loop;
    delete from orders where id = o.id;   -- order_items cascade
    n := n + 1;
  end loop;
  return n;
end $$;

-- ------------------------------------------------- build an order from a cart ----
-- Same pricing as the product page (lib/pricing.ts): purity rate x scaled weight,
-- + making + stone, + 3% GST, whole rupees. Locks products and ring sizes, checks
-- and reserves stock, snapshots every line into order_items AND orders.items.
create or replace function public.create_order_from_cart(
  p_user uuid,
  p_status order_status,
  p_gift_wrap boolean,
  p_gift_message text,
  p_shipping jsonb,
  p_clear_cart boolean
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  gold numeric;
  silver numeric;
  r record;
  rs record;
  ring_sz integer;
  size_txt text;
  pcode text;
  plabel text;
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
  lines jsonb := '[]'::jsonb;
begin
  if p_user is null then raise exception 'Please sign in to place an order'; end if;
  if p_gift_message is not null and char_length(p_gift_message) > 150 then
    raise exception 'Gift message must be 150 characters or fewer';
  end if;

  select rate_per_gram into gold from metal_rates where metal = 'gold';
  select rate_per_gram into silver from metal_rates where metal = 'silver';

  insert into orders (user_id, status, subtotal, total, gift_wrap, gift_wrap_fee, gift_message,
                      gold_rate_snapshot, silver_rate_snapshot, shipping_address)
  values (p_user, p_status, 0, 0, p_gift_wrap, fee,
          case when p_gift_wrap then nullif(trim(p_gift_message), '') end, gold, silver, p_shipping)
  returning id into new_order;

  for r in
    select c.quantity, c.ring_size_id, c.purity as c_purity, c.size_label as c_size,
           p.id as pid, p.name, p.category, p.metal, p.purity, p.weight_grams, p.making_charge,
           p.fixed_price, p.stock, p.is_active, p.default_purity, p.net_weight_grams,
           p.making_charge_per_gram, p.stone_value, p.base_size,
           coalesce(p.image_url, p.image) as img
    from cart_items c join products p on p.id = c.product_id
    where c.user_id = p_user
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
      w := r.weight_grams; rate := null; mk := 0; stone := 0; gst_unit := 0; metal_val := r.fixed_price;
      unit := r.fixed_price;
      pcode := r.purity; plabel := r.purity;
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
      plabel := purity_label(r.metal::text, pcode);
    end if;

    insert into order_items (order_id, product_id, product_name, metal, purity, weight_grams,
                             making_charge, rate_per_gram, ring_size, quantity, unit_price, line_total,
                             size_label, stone_value, gst)
    values (new_order, r.pid, r.name, r.metal, plabel, w, mk, rate,
            ring_sz, r.quantity, unit, unit * r.quantity,
            case when ring_sz is null then size_txt end, stone, gst_unit);

    lines := lines || jsonb_build_object(
      'product_id', r.pid, 'name', r.name, 'image_url', r.img,
      'selected_purity', plabel, 'selected_size', size_txt,
      'quantity', r.quantity, 'weight_grams', w, 'rate_per_gram', rate,
      'metal_value', metal_val, 'making_charge', mk, 'stone_value', stone, 'gst', gst_unit,
      'unit_price', unit, 'line_total', unit * r.quantity);
    sub := sub + unit * r.quantity;
    n := n + 1;
  end loop;

  if n = 0 then raise exception 'Your cart is empty'; end if;

  update orders
     set subtotal = sub, total = sub + fee, total_amount = sub + fee, items = lines
   where id = new_order;
  if p_clear_cart then delete from cart_items where user_id = p_user; end if;
  return new_order;
end $$;

-- ----------------------------------------------------- 1. start a payment ----
create or replace function public.create_pending_order(
  p_user uuid,
  p_gift_wrap boolean,
  p_gift_message text,
  p_shipping jsonb
) returns table (order_id uuid, total_amount numeric)
language plpgsql security definer set search_path = public as $$
declare
  new_order uuid;
begin
  if p_shipping is null or jsonb_typeof(p_shipping) <> 'object' then
    raise exception 'Shipping details are required';
  end if;
  perform release_pending_orders(p_user);   -- an earlier unpaid attempt must not hold stock
  new_order := create_order_from_cart(p_user, 'pending', p_gift_wrap, p_gift_message, p_shipping, false);
  return query select o.id, o.total_amount from orders o where o.id = new_order;
end $$;

-- ------------------------------------------------- 2. payment is verified ----
create or replace function public.mark_order_paid(
  p_user uuid,
  p_razorpay_order_id text,
  p_razorpay_payment_id text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  o orders;
begin
  select * into o from orders
   where razorpay_order_id = p_razorpay_order_id and user_id = p_user
   for update;
  if not found then raise exception 'Order not found'; end if;

  if o.status = 'paid' then
    if o.razorpay_payment_id = p_razorpay_payment_id then return o.id; end if;   -- verify retried
    raise exception 'Order is already paid with a different payment';
  end if;
  if o.status <> 'pending' then
    raise exception 'Order expired before payment was confirmed; quote payment id % to support', p_razorpay_payment_id;
  end if;

  update orders set status = 'paid', razorpay_payment_id = p_razorpay_payment_id where id = o.id;
  delete from cart_items where user_id = p_user;
  return o.id;
end $$;

-- ---------------------------------------- 3. drop a pending order (API error) ----
create or replace function public.cancel_pending_order(p_user uuid, p_order uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform release_pending_orders(p_user, p_order);
end $$;

-- ------------------------------------------------------------- permissions ----
revoke all on function public.release_pending_orders(uuid, uuid) from public, anon, authenticated;
revoke all on function public.create_order_from_cart(uuid, order_status, boolean, text, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.create_pending_order(uuid, boolean, text, jsonb) from public, anon, authenticated;
revoke all on function public.mark_order_paid(uuid, text, text) from public, anon, authenticated;
revoke all on function public.cancel_pending_order(uuid, uuid) from public, anon, authenticated;
grant execute on function public.release_pending_orders(uuid, uuid) to service_role;
grant execute on function public.create_pending_order(uuid, boolean, text, jsonb) to service_role;
grant execute on function public.mark_order_paid(uuid, text, text) to service_role;
grant execute on function public.cancel_pending_order(uuid, uuid) to service_role;

-- The old demo checkout created orders without any payment; with Razorpay live it
-- would let any signed-in user order for free.
revoke execute on function public.place_order(boolean, text) from public, anon, authenticated;

commit;
