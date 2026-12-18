-- GehnaBox database schema
-- Run in Supabase Dashboard -> SQL Editor (idempotent for the objects below it
-- creates; to reset, drop the tables first). Then run supabase/seed.sql.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- enums ----
do $$ begin
  create type user_role as enum ('user', 'admin');
exception when duplicate_object then null; end $$;
do $$ begin
  create type metal_type as enum ('gold', 'silver', 'fashion');
exception when duplicate_object then null; end $$;
do $$ begin
  create type product_category as enum ('ring', 'earring', 'necklace', 'bangle', 'bracelet', 'set');
exception when duplicate_object then null; end $$;
do $$ begin
  create type occasion_type as enum ('daily', 'party', 'wedding');
exception when duplicate_object then null; end $$;
do $$ begin
  create type order_status as enum ('placed', 'shipped', 'delivered', 'cancelled');
exception when duplicate_object then null; end $$;

-- ------------------------------------------------------------- profiles ----
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text,
  phone      text,
  role       user_role not null default 'user',
  created_at timestamptz not null default now()
);

-- Create a profile row automatically on sign-up (role always starts as 'user').
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Admin check used by RLS policies (security definer avoids policy recursion).
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- ---------------------------------------------------------- metal_rates ----
-- One row per priced metal. Admin edits these; catalog prices follow instantly.
create table if not exists public.metal_rates (
  metal         metal_type primary key check (metal in ('gold', 'silver')),
  rate_per_gram numeric(10, 2) not null check (rate_per_gram > 0),
  updated_at    timestamptz not null default now(),
  updated_by    uuid references auth.users (id)
);

-- ------------------------------------------------------------- products ----
create table if not exists public.products (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  name          text not null,
  description   text,
  category      product_category not null,
  metal         metal_type not null,
  weight_grams  numeric(8, 3) not null check (weight_grams > 0),
  purity        text not null,                      -- e.g. '22K', '925 Sterling', 'Alloy'
  making_charge numeric(10, 2) not null default 0 check (making_charge >= 0),
  fixed_price   numeric(10, 2) check (fixed_price > 0), -- fashion only
  image         text not null,
  occasion      occasion_type not null,
  stock         integer not null default 0 check (stock >= 0), -- non-ring items; rings use ring_sizes
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  -- Fashion items use a fixed price; gold/silver are priced from live rates.
  constraint fashion_has_fixed_price check (
    (metal = 'fashion' and fixed_price is not null) or (metal <> 'fashion' and fixed_price is null)
  ),
  constraint rings_use_size_stock check (category <> 'ring' or stock = 0)
);
create index if not exists products_category_idx on public.products (category);
create index if not exists products_metal_idx on public.products (metal);
create index if not exists products_occasion_idx on public.products (occasion);

-- Size-specific ring stock (rule 3)
create table if not exists public.ring_sizes (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  size       integer not null check (size between 6 and 30), -- Indian ring size
  stock      integer not null default 0 check (stock >= 0),
  unique (product_id, size)
);

-- ----------------------------------------------------------- cart_items ----
create table if not exists public.cart_items (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  product_id   uuid not null references public.products (id) on delete cascade,
  ring_size_id uuid references public.ring_sizes (id) on delete cascade,
  quantity     integer not null default 1 check (quantity > 0),
  created_at   timestamptz not null default now()
);
-- one line per product+size per user (null size treated as 0 for uniqueness)
create unique index if not exists cart_items_unique_line
  on public.cart_items (user_id, product_id, coalesce(ring_size_id, '00000000-0000-0000-0000-000000000000'));

-- Rule 3: a ring needs a size; the size must belong to that ring and have stock.
create or replace function public.validate_cart_item()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  cat product_category;
  size_stock integer;
  size_product uuid;
begin
  select category into cat from public.products where id = new.product_id;
  if cat = 'ring' then
    if new.ring_size_id is null then
      raise exception 'Select a ring size before adding to cart';
    end if;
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
  elsif new.ring_size_id is not null then
    raise exception 'Ring size is only valid for rings';
  end if;
  return new;
end $$;

drop trigger if exists cart_items_validate on public.cart_items;
create trigger cart_items_validate
  before insert or update on public.cart_items
  for each row execute function public.validate_cart_item();

-- --------------------------------------------------------------- orders ----
-- Rule 4: every price here is a snapshot; later rate changes never touch it.
create table if not exists public.orders (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id),
  status       order_status not null default 'placed',
  subtotal     numeric(12, 2) not null check (subtotal >= 0),
  gift_wrap    boolean not null default false,
  gift_wrap_fee numeric(10, 2) not null default 0 check (gift_wrap_fee >= 0),
  gift_message text check (gift_message is null or char_length(gift_message) <= 150),
  total        numeric(12, 2) not null check (total >= 0),
  gold_rate_snapshot   numeric(10, 2),
  silver_rate_snapshot numeric(10, 2),
  created_at   timestamptz not null default now()
);
create index if not exists orders_user_idx on public.orders (user_id, created_at desc);

create table if not exists public.order_items (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references public.orders (id) on delete cascade,
  product_id      uuid references public.products (id) on delete set null,
  product_name    text not null,
  metal           metal_type not null,
  purity          text not null,
  weight_grams    numeric(8, 3) not null,
  making_charge   numeric(10, 2) not null,
  rate_per_gram   numeric(10, 2),            -- null for fashion
  ring_size       integer,
  quantity        integer not null check (quantity > 0),
  unit_price      numeric(12, 2) not null check (unit_price >= 0),
  line_total      numeric(12, 2) not null check (line_total >= 0)
);
create index if not exists order_items_order_idx on public.order_items (order_id);

-- -------------------------------------------------------------- reviews ----
create table if not exists public.reviews (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  rating     integer not null check (rating between 1 and 5),
  comment    text,
  created_at timestamptz not null default now(),
  unique (product_id, user_id)
);

-- ------------------------------------------------------------------ RLS ----
alter table public.profiles    enable row level security;
alter table public.metal_rates enable row level security;
alter table public.products    enable row level security;
alter table public.ring_sizes  enable row level security;
alter table public.cart_items  enable row level security;
alter table public.orders      enable row level security;
alter table public.order_items enable row level security;
alter table public.reviews     enable row level security;

-- profiles: read/update own; admins read all. Users can never change `role`.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or public.is_admin());
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from anon, authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- metal_rates / products / ring_sizes: public read, admin write.
drop policy if exists metal_rates_read on public.metal_rates;
create policy metal_rates_read on public.metal_rates for select using (true);
drop policy if exists metal_rates_admin on public.metal_rates;
create policy metal_rates_admin on public.metal_rates for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists products_read on public.products;
create policy products_read on public.products for select
  using (is_active or public.is_admin());
drop policy if exists products_admin on public.products;
create policy products_admin on public.products for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists ring_sizes_read on public.ring_sizes;
create policy ring_sizes_read on public.ring_sizes for select using (true);
drop policy if exists ring_sizes_admin on public.ring_sizes;
create policy ring_sizes_admin on public.ring_sizes for all
  using (public.is_admin()) with check (public.is_admin());

-- cart: owner only.
drop policy if exists cart_owner on public.cart_items;
create policy cart_owner on public.cart_items for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- orders: owner (or admin) can read. Clients can NOT insert orders or items
-- directly (prices would be forgeable): orders are created only by place_order().
drop policy if exists orders_select on public.orders;
create policy orders_select on public.orders for select
  using (user_id = auth.uid() or public.is_admin());
drop policy if exists orders_insert on public.orders;
drop policy if exists orders_admin_update on public.orders;
create policy orders_admin_update on public.orders for update
  using (public.is_admin()) with check (public.is_admin());
revoke update on public.orders from anon, authenticated;
grant update (status) on public.orders to authenticated; -- RLS limits this to admins

drop policy if exists order_items_select on public.order_items;
create policy order_items_select on public.order_items for select
  using (exists (
    select 1 from public.orders o
    where o.id = order_id and (o.user_id = auth.uid() or public.is_admin())
  ));
drop policy if exists order_items_insert on public.order_items;

-- reviews: public read, authors write their own.
drop policy if exists reviews_read on public.reviews;
create policy reviews_read on public.reviews for select using (true);
drop policy if exists reviews_write on public.reviews;
create policy reviews_write on public.reviews for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ------------------------------------------------------------ checkout ----
-- Atomic fake checkout (no real payment). Runs as the caller (auth.uid()):
--  * prices every cart line from the CURRENT metal rates (never client values)
--  * locks and decrements stock (ring size stock for rings)
--  * snapshots unit/line prices and the rates into orders / order_items
--  * clears the cart, all in one transaction. Any failure rolls everything back.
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
  sz integer;
  unit numeric;
  rate numeric;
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
    select c.quantity, c.ring_size_id, p.id as pid, p.name, p.category, p.metal, p.purity,
           p.weight_grams, p.making_charge, p.fixed_price, p.stock, p.is_active
    from cart_items c join products p on p.id = c.product_id
    where c.user_id = uid
    order by c.created_at
    for update of p
  loop
    sz := null;
    if not r.is_active then raise exception '% is no longer available', r.name; end if;

    if r.category = 'ring' then
      select * into rs from ring_sizes where id = r.ring_size_id and product_id = r.pid for update;
      if not found then raise exception 'Select a size for %', r.name; end if;
      if rs.stock < r.quantity then
        raise exception 'Only % left of % in size %', rs.stock, r.name, rs.size;
      end if;
      update ring_sizes set stock = stock - r.quantity where id = rs.id;
      sz := rs.size;
    else
      if r.stock < r.quantity then
        raise exception 'Only % left of %', r.stock, r.name;
      end if;
      update products set stock = stock - r.quantity where id = r.pid;
    end if;

    if r.metal = 'fashion' then
      unit := r.fixed_price; rate := null;
    else
      rate := case r.metal when 'gold' then gold else silver end;
      if rate is null then raise exception 'No % rate configured', r.metal; end if;
      unit := round(r.weight_grams * rate + r.making_charge, 0);
    end if;

    insert into order_items (order_id, product_id, product_name, metal, purity, weight_grams,
                             making_charge, rate_per_gram, ring_size, quantity, unit_price, line_total)
    values (new_order, r.pid, r.name, r.metal, r.purity, r.weight_grams, r.making_charge, rate,
            sz, r.quantity, unit, unit * r.quantity);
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
