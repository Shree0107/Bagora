-- =============================================================================
-- YALUNE — 12_inventory.sql
-- Inventory management: a stock ledger, 15-minute checkout reservations,
-- returns, a staff role, an audit log and low-stock alerts.
-- Run AFTER 01–11. Safe to re-run. Keeps every existing row.
--
-- The rules this file enforces:
--   * product_variants.stock_on_hand changes ONLY through inventory_movements
--     (record_inventory_movement). A trigger refuses any other change.
--   * available = stock_on_hand − reserved_quantity. Online checkouts reserve
--     stock for 15 minutes; COD orders and paid online orders become `sale`s.
--   * Cancelling an order before it ships puts back exactly what it sold.
--   * Staff can receive stock, process returns, view stock and orders and make
--     small adjustments. Only admins change prices, products, settings and
--     large adjustments.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 0. Staff role
-- ---------------------------------------------------------------------------
alter type public.user_role add value if not exists 'staff';

-- Admin or staff ("the shop team"). Compares as text so it works in the same
-- transaction that adds the enum value.
create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role::text in ('admin', 'staff')
  );
$$;
grant execute on function public.is_staff() to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 1. Store settings (one row)
-- ---------------------------------------------------------------------------
create table if not exists public.store_settings (
  id                  boolean primary key default true check (id),
  low_stock_threshold integer not null default 10 check (low_stock_threshold between 0 and 10000),
  staff_adjust_limit  integer not null default 5  check (staff_adjust_limit between 0 and 100000),
  reservation_minutes integer not null default 15 check (reservation_minutes between 1 and 120),
  updated_at          timestamptz not null default now(),
  updated_by          uuid
);
insert into public.store_settings (id) values (true) on conflict (id) do nothing;

drop trigger if exists set_updated_at on public.store_settings;
create trigger set_updated_at before update on public.store_settings
  for each row execute function public.set_updated_at();

create or replace function public.stamp_settings_editor()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_by := (select auth.uid());
  return new;
end;
$$;
drop trigger if exists stamp_settings_editor on public.store_settings;
create trigger stamp_settings_editor before update on public.store_settings
  for each row execute function public.stamp_settings_editor();

-- ---------------------------------------------------------------------------
-- 2. Variants: stock_on_hand, reserved_quantity, colour price override, SKU
-- ---------------------------------------------------------------------------
do $$ begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'product_variants'
               and column_name = 'stock' and is_generated = 'NEVER') then
    alter table public.product_variants rename column stock to stock_on_hand;
  end if;
end $$;

alter table public.product_variants add column if not exists reserved_quantity integer not null default 0;
alter table public.product_variants add column if not exists price_inr_paise  integer;
-- Read-only alias so code that still reads `stock` keeps working. Drop once nothing uses it.
alter table public.product_variants add column if not exists stock integer generated always as (stock_on_hand) stored;
-- What a customer can buy right now.
alter table public.product_variants add column if not exists available integer generated always as (stock_on_hand - reserved_quantity) stored;

do $$ begin
  alter table public.product_variants add constraint product_variants_reserved_check
    check (reserved_quantity >= 0 and reserved_quantity <= stock_on_hand);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.product_variants add constraint product_variants_price_inr_paise_check
    check (price_inr_paise is null or price_inr_paise between 100 and 100000000);
exception when duplicate_object then null; end $$;

-- SKU from the model name and colour: "The Héritage Tote" + "Bordeaux" → YAL-HERI-BOR.
create or replace function public.suggest_sku(p_product_id uuid, p_colour text, p_exclude uuid default null)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_from constant text := 'ÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝ';
  c_to   constant text := 'AAAAAACEEEEIIIINOOOOOUUUUY';
  v_name  text;
  v_model text;
  v_col   text;
  v_base  text;
  v_try   text;
  n       integer := 1;
begin
  select name into v_name from public.products where id = p_product_id;
  v_model := translate(upper(regexp_replace(coalesce(v_name, ''), '^\s*the\s+', '', 'i')), c_from, c_to);
  v_model := left(regexp_replace(split_part(btrim(regexp_replace(v_model, '[^A-Z0-9 ]', '', 'g')), ' ', 1), '[^A-Z0-9]', '', 'g'), 4);
  v_col   := left(regexp_replace(translate(upper(coalesce(p_colour, '')), c_from, c_to), '[^A-Z0-9]', '', 'g'), 3);
  if v_model = '' then v_model := 'BAG'; end if;
  if v_col = '' then v_col := 'STD'; end if;
  v_base := 'YAL-' || v_model || '-' || v_col;
  v_try := v_base;
  while exists (select 1 from public.product_variants where sku = v_try and id is distinct from p_exclude) loop
    n := n + 1;
    v_try := v_base || n;
  end loop;
  return v_try;
end;
$$;
grant execute on function public.suggest_sku(uuid, text, uuid) to authenticated, service_role;

-- The ledger-only rule, plus SKU tidy-up.
create or replace function public.guard_variant_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(current_setting('yalune.ledger', true), '') <> 'on' then
    if tg_op = 'INSERT' then
      if new.stock_on_hand <> 0 or new.reserved_quantity <> 0 then
        raise exception 'New colours start at 0 stock. Use Receive stock to add pieces.' using errcode = 'P0001';
      end if;
    elsif new.stock_on_hand is distinct from old.stock_on_hand
       or new.reserved_quantity is distinct from old.reserved_quantity then
      raise exception 'Stock can only change through inventory movements (receive, adjust, sale, return).' using errcode = 'P0001';
    end if;
  end if;

  if new.sku is null or btrim(new.sku) = '' then
    new.sku := public.suggest_sku(new.product_id, new.colour_name, new.id);
  else
    new.sku := upper(btrim(new.sku));
  end if;
  return new;
end;
$$;

-- Give the existing colours their SKUs (only where missing). Runs before the guard exists.
do $$
declare r record;
begin
  for r in select id, product_id, colour_name from public.product_variants where sku is null or btrim(sku) = '' order by created_at, id loop
    update public.product_variants set sku = public.suggest_sku(r.product_id, r.colour_name, r.id) where id = r.id;
  end loop;
end $$;

drop trigger if exists guard_variant_stock on public.product_variants;
create trigger guard_variant_stock before insert or update on public.product_variants
  for each row execute function public.guard_variant_stock();

alter table public.product_variants alter column sku set not null;
do $$ begin
  alter table public.product_variants add constraint product_variants_sku_format_check
    check (sku ~ '^YAL-[A-Z0-9]+-[A-Z0-9]+$');
exception when duplicate_object then null; end $$;

-- products.stock = SUM of active colours' AVAILABLE stock (listings, "in stock" filter).
create or replace function public.sync_product_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product uuid := coalesce(new.product_id, old.product_id);
begin
  update public.products p
  set stock = coalesce((select sum(v.stock_on_hand - v.reserved_quantity) from public.product_variants v
                        where v.product_id = v_product and v.is_active), 0)
  where p.id = v_product;
  if tg_op = 'UPDATE' and old.product_id is distinct from new.product_id then
    update public.products p
    set stock = coalesce((select sum(v.stock_on_hand - v.reserved_quantity) from public.product_variants v
                          where v.product_id = old.product_id and v.is_active), 0)
    where p.id = old.product_id;
  end if;
  return null;
end;
$$;

update public.products p
set stock = coalesce((select sum(v.stock_on_hand - v.reserved_quantity) from public.product_variants v
                      where v.product_id = p.id and v.is_active), 0)
where p.stock is distinct from coalesce((select sum(v.stock_on_hand - v.reserved_quantity) from public.product_variants v
                      where v.product_id = p.id and v.is_active), 0);

-- ---------------------------------------------------------------------------
-- 3. The ledger
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.inventory_movement_type as enum
    ('purchase_receipt', 'sale', 'cancellation', 'return_restock', 'damaged', 'adjustment');
exception when duplicate_object then null; end $$;

create table if not exists public.inventory_movements (
  id            bigint generated always as identity primary key,
  variant_id    uuid not null references public.product_variants (id) on delete restrict,
  quantity      integer not null check (quantity <> 0),
  type          public.inventory_movement_type not null,
  balance_after integer not null check (balance_after >= 0),
  reference     text check (length(reference) <= 200),
  reason        text check (length(reason) <= 500),
  order_id      uuid references public.orders (id) on delete set null,
  return_id     uuid,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  constraint inventory_movements_sign_check check (
       (type in ('purchase_receipt', 'cancellation', 'return_restock') and quantity > 0)
    or (type in ('sale', 'damaged') and quantity < 0)
    or  type = 'adjustment')
);
create index if not exists inventory_movements_variant_idx on public.inventory_movements (variant_id, created_at desc);
create index if not exists inventory_movements_type_idx    on public.inventory_movements (type, created_at desc);
create index if not exists inventory_movements_actor_idx   on public.inventory_movements (created_by, created_at desc);
create index if not exists inventory_movements_order_idx   on public.inventory_movements (order_id) where order_id is not null;
create index if not exists inventory_movements_created_idx on public.inventory_movements (created_at desc);

-- Low-stock / out-of-stock alerts waiting to be sent (an outbox).
create table if not exists public.stock_alerts (
  id         bigint generated always as identity primary key,
  variant_id uuid not null references public.product_variants (id) on delete cascade,
  kind       text not null check (kind in ('low', 'out')),
  balance    integer not null,
  threshold  integer not null,
  channel    text not null default 'email' check (channel in ('email', 'whatsapp')),
  created_at timestamptz not null default now(),
  sent_at    timestamptz,
  error      text
);
create index if not exists stock_alerts_variant_idx on public.stock_alerts (variant_id);
create index if not exists stock_alerts_unsent_idx  on public.stock_alerts (created_at) where sent_at is null;

-- Short order reference used in the ledger, same as the site: #1A2B3C4D.
create or replace function public.order_ref(p_order_id uuid)
returns text
language sql
immutable
set search_path = ''
as $$ select '#' || upper(left(p_order_id::text, 8)) $$;

/**
 * THE way stock changes. Locks the colour, refuses to go below zero or below
 * what is reserved, moves stock_on_hand, writes the movement, raises alerts.
 * p_release_reserved converts that many reserved pieces in the same step (a sale).
 * Internal: not callable by site visitors.
 */
create or replace function public.record_inventory_movement(
  p_variant_id       uuid,
  p_quantity         integer,
  p_type             public.inventory_movement_type,
  p_reference        text default null,
  p_reason           text default null,
  p_order_id         uuid default null,
  p_actor            uuid default null,
  p_release_reserved integer default 0,
  p_return_id        uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v         public.product_variants%rowtype;
  v_label   text;
  v_new     integer;
  v_res     integer;
  v_thresh  integer;
begin
  if p_quantity is null or p_quantity = 0 then
    raise exception 'Quantity must not be zero' using errcode = '22023';
  end if;

  select * into v from public.product_variants where id = p_variant_id for update;
  if not found then
    raise exception 'Unknown colour %', p_variant_id using errcode = 'P0002';
  end if;
  select p.name || ' – ' || v.colour_name into v_label from public.products p where p.id = v.product_id;

  v_new := v.stock_on_hand + p_quantity;
  v_res := v.reserved_quantity - coalesce(p_release_reserved, 0);
  if v_res < 0 then v_res := 0; end if;
  if v_new < 0 or v_new < v_res then
    raise exception 'insufficient_stock: %', v_label using errcode = 'P0001',
      detail = format('on hand %s, reserved %s, change %s', v.stock_on_hand, v.reserved_quantity, p_quantity);
  end if;

  perform set_config('yalune.ledger', 'on', true);
  update public.product_variants
  set stock_on_hand = v_new, reserved_quantity = v_res
  where id = p_variant_id;
  perform set_config('yalune.ledger', 'off', true);

  insert into public.inventory_movements
    (variant_id, quantity, type, balance_after, reference, reason, order_id, return_id, created_by)
  values
    (p_variant_id, p_quantity, p_type, v_new, nullif(btrim(p_reference), ''), nullif(btrim(p_reason), ''),
     p_order_id, p_return_id, p_actor);

  -- Alert when this movement takes the colour to/below the threshold, or to zero.
  select low_stock_threshold into v_thresh from public.store_settings where id;
  v_thresh := coalesce(v_thresh, 10);
  if v_new = 0 and v.stock_on_hand > 0 then
    insert into public.stock_alerts (variant_id, kind, balance, threshold) values (p_variant_id, 'out', v_new, v_thresh);
  elsif v_new <= v_thresh and v.stock_on_hand > v_thresh then
    insert into public.stock_alerts (variant_id, kind, balance, threshold) values (p_variant_id, 'low', v_new, v_thresh);
  end if;

  return v_new;
end;
$$;
revoke execute on function public.record_inventory_movement(uuid, integer, public.inventory_movement_type, text, text, uuid, uuid, integer, uuid) from public, anon, authenticated;
grant  execute on function public.record_inventory_movement(uuid, integer, public.inventory_movement_type, text, text, uuid, uuid, integer, uuid) to service_role;

-- Every colour whose stock does not equal the sum of its movements (should be none).
create or replace function public.inventory_ledger_mismatches()
returns table (variant_id uuid, sku text, stock_on_hand integer, ledger_sum integer)
language sql
stable
security definer
set search_path = ''
as $$
  select v.id, v.sku, v.stock_on_hand, coalesce(sum(m.quantity), 0)::integer
  from public.product_variants v
  left join public.inventory_movements m on m.variant_id = v.id
  where (select public.is_staff()) or (select auth.role()) = 'service_role' or current_user = 'postgres'
  group by v.id, v.sku, v.stock_on_hand
  having v.stock_on_hand <> coalesce(sum(m.quantity), 0);
$$;
revoke execute on function public.inventory_ledger_mismatches() from public, anon;
grant  execute on function public.inventory_ledger_mismatches() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Order lines → colours (shared helper)
-- ---------------------------------------------------------------------------
create or replace function public.order_variant_lines(p_order_id uuid)
returns table (variant_id uuid, qty integer)
language sql
stable
security definer
set search_path = ''
as $$
  select s.vid, sum(s.qty)::integer
  from (
    select coalesce(oi.variant_id,
             (select v2.id from public.product_variants v2
              where v2.product_id = oi.product_id order by v2.sort_order, v2.created_at limit 1)) as vid,
           oi.quantity as qty
    from public.order_items oi
    where oi.order_id = p_order_id
  ) s
  where s.vid is not null
  group by s.vid;
$$;
revoke execute on function public.order_variant_lines(uuid) from public, anon, authenticated;
grant  execute on function public.order_variant_lines(uuid) to service_role;

alter table public.orders add column if not exists stock_conflict boolean not null default false;

-- Opening balances (once, for colours with no movements yet).
-- Orders that already took stock before the ledger (confirmed COD, paid,
-- shipped, delivered) get their `sale` rows, so cancelling one later puts the
-- stock back. The opening receipt is today's stock PLUS those units, so the
-- ledger still adds up to exactly today's stock.
do $$
declare
  r record;
begin
  if exists (select 1 from public.inventory_movements) then
    return;  -- the ledger already started
  end if;

  create temporary table legacy_sales on commit drop as
  select o.id as order_id, o.created_at, l.variant_id, l.qty
  from public.orders o
  cross join lateral public.order_variant_lines(o.id) l
  where o.status::text in ('confirmed', 'paid', 'shipped', 'delivered');

  insert into public.inventory_movements (variant_id, quantity, type, balance_after, reference, reason)
  select v.id, v.stock_on_hand + coalesce(s.qty, 0), 'purchase_receipt', v.stock_on_hand + coalesce(s.qty, 0),
         'OPENING-BALANCE', 'Opening stock when the ledger started'
  from public.product_variants v
  left join (select variant_id, sum(qty)::integer as qty from legacy_sales group by variant_id) s on s.variant_id = v.id
  where v.stock_on_hand + coalesce(s.qty, 0) > 0
  order by v.id;

  for r in
    select ls.*, v.stock_on_hand + sum(ls.qty) over (partition by ls.variant_id order by ls.created_at, ls.order_id
             rows between current row and unbounded following) - ls.qty as balance
    from legacy_sales ls
    join public.product_variants v on v.id = ls.variant_id
    order by ls.created_at, ls.order_id
  loop
    insert into public.inventory_movements (variant_id, quantity, type, balance_after, reference, reason, order_id)
    values (r.variant_id, -r.qty, 'sale', r.balance, public.order_ref(r.order_id), 'Sold before the ledger started', r.order_id);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Reservations (online checkout holds stock for 15 minutes)
-- ---------------------------------------------------------------------------
create table if not exists public.stock_reservations (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.orders (id) on delete cascade,
  variant_id  uuid not null references public.product_variants (id) on delete cascade,
  quantity    integer not null check (quantity > 0),
  status      text not null default 'active' check (status in ('active', 'consumed', 'released')),
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now(),
  released_at timestamptz,
  unique (order_id, variant_id)
);
create index if not exists stock_reservations_variant_idx on public.stock_reservations (variant_id);
create index if not exists stock_reservations_active_idx  on public.stock_reservations (expires_at) where status = 'active';

-- Release one reservation row (caller holds no conflicting locks).
create or replace function public.release_reservation_row(p_id bigint, p_status text default 'released')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.stock_reservations%rowtype;
begin
  select * into r from public.stock_reservations where id = p_id for update;
  if not found or r.status <> 'active' then
    return;
  end if;
  perform 1 from public.product_variants where id = r.variant_id for update;
  perform set_config('yalune.ledger', 'on', true);
  update public.product_variants
  set reserved_quantity = greatest(reserved_quantity - r.quantity, 0)
  where id = r.variant_id;
  perform set_config('yalune.ledger', 'off', true);
  update public.stock_reservations
  set status = p_status, released_at = now()
  where id = p_id;
end;
$$;
revoke execute on function public.release_reservation_row(bigint, text) from public, anon, authenticated;
grant  execute on function public.release_reservation_row(bigint, text) to service_role;

-- Payment failed / order cancelled: give the held pieces back.
create or replace function public.release_order_reservations(p_order_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  n integer := 0;
begin
  for r in
    select id from public.stock_reservations
    where order_id = p_order_id and status = 'active'
    order by variant_id
  loop
    perform public.release_reservation_row(r.id, 'released');
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function public.release_order_reservations(uuid) from public, anon, authenticated;
grant  execute on function public.release_order_reservations(uuid) to service_role;

-- Every reservation past its 15 minutes goes back on sale. Run by pg_cron each
-- minute, and also at the start of every checkout.
create or replace function public.release_expired_reservations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  n integer := 0;
begin
  for r in
    select id from public.stock_reservations
    where status = 'active' and expires_at <= now()
    order by variant_id
    for update skip locked
  loop
    perform public.release_reservation_row(r.id, 'released');
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function public.release_expired_reservations() from public, anon, authenticated;
grant  execute on function public.release_expired_reservations() to service_role;

-- Online checkout: hold every line for reservation_minutes, or refuse with
-- `insufficient_stock: <bag – colour>, …`. Returns when the hold expires.
create or replace function public.reserve_order_stock(p_order_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order   public.orders%rowtype;
  v_minutes integer;
  v_expires timestamptz;
  v_short   text;
begin
  perform public.release_expired_reservations();

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order % not found', p_order_id;
  end if;
  if v_order.payment_provider is distinct from 'razorpay' then
    raise exception 'Order % is not an online order', p_order_id;
  end if;
  if v_order.status::text <> 'pending' or v_order.payment_status = 'paid' then
    raise exception 'Order % is not awaiting payment', p_order_id;
  end if;

  select reservation_minutes into v_minutes from public.store_settings where id;
  v_expires := now() + make_interval(mins => coalesce(v_minutes, 15));

  -- Same checkout retried: extend the existing hold.
  if exists (select 1 from public.stock_reservations where order_id = p_order_id and status = 'active') then
    update public.stock_reservations set expires_at = v_expires
    where order_id = p_order_id and status = 'active';
    return v_expires;
  end if;

  -- Lock every colour in id order (deadlock-safe), then check what is available.
  perform 1 from public.product_variants
  where id in (select l.variant_id from public.order_variant_lines(p_order_id) l)
  order by id
  for update;

  select string_agg(p.name || ' – ' || v.colour_name, ', ' order by p.name, v.colour_name) into v_short
  from public.order_variant_lines(p_order_id) l
  join public.product_variants v on v.id = l.variant_id
  join public.products p on p.id = v.product_id
  where not v.is_active or not p.is_active or v.stock_on_hand - v.reserved_quantity < l.qty;
  if v_short is not null then
    raise exception 'insufficient_stock: %', v_short using errcode = 'P0001';
  end if;

  perform set_config('yalune.ledger', 'on', true);
  update public.product_variants v
  set reserved_quantity = v.reserved_quantity + l.qty
  from public.order_variant_lines(p_order_id) l
  where v.id = l.variant_id;
  perform set_config('yalune.ledger', 'off', true);

  insert into public.stock_reservations (order_id, variant_id, quantity, expires_at)
  select p_order_id, l.variant_id, l.qty, v_expires from public.order_variant_lines(p_order_id) l
  on conflict (order_id, variant_id) do update
    set quantity = excluded.quantity, status = 'active', expires_at = excluded.expires_at, released_at = null;

  return v_expires;
end;
$$;
revoke execute on function public.reserve_order_stock(uuid) from public, anon, authenticated;
grant  execute on function public.reserve_order_stock(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 6. Sales, payment, cancellation
-- ---------------------------------------------------------------------------
/**
 * Turn an order into `sale` movements (once; repeated calls do nothing).
 * Uses the order's reservation where there is one.
 *   strict  (COD):    refuses the whole order if any colour is short.
 *   !strict (paid):   the money is taken, so it sells what is there and
 *                     returns true = stock conflict (refund / restock needed).
 * Also clears the bought lines from the customer's saved bag.
 */
create or replace function public.sell_order_stock(p_order_id uuid, p_strict boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  r          record;
  v_user     uuid;
  v_short    text;
  v_conflict boolean := false;
  v_sell     integer;
begin
  if exists (select 1 from public.inventory_movements where order_id = p_order_id and type = 'sale') then
    return false;
  end if;
  select user_id into v_user from public.orders where id = p_order_id;

  perform 1 from public.product_variants
  where id in (select l.variant_id from public.order_variant_lines(p_order_id) l)
  order by id
  for update;

  -- Available to THIS order = on hand − everyone else's holds.
  select string_agg(p.name || ' – ' || v.colour_name, ', ' order by p.name, v.colour_name) into v_short
  from public.order_variant_lines(p_order_id) l
  join public.product_variants v on v.id = l.variant_id
  join public.products p on p.id = v.product_id
  left join public.stock_reservations sr
    on sr.order_id = p_order_id and sr.variant_id = l.variant_id and sr.status = 'active'
  where v.stock_on_hand - (v.reserved_quantity - coalesce(sr.quantity, 0)) < l.qty;

  if v_short is not null and p_strict then
    raise exception 'insufficient_stock: %', v_short using errcode = 'P0001';
  end if;

  for r in
    select l.variant_id, l.qty, coalesce(sr.quantity, 0) as held,
           v.stock_on_hand, v.reserved_quantity
    from public.order_variant_lines(p_order_id) l
    join public.product_variants v on v.id = l.variant_id
    left join public.stock_reservations sr
      on sr.order_id = p_order_id and sr.variant_id = l.variant_id and sr.status = 'active'
    order by l.variant_id
  loop
    v_sell := least(r.qty, r.stock_on_hand - (r.reserved_quantity - r.held));
    if v_sell < r.qty then
      v_conflict := true;
    end if;
    if v_sell > 0 then
      perform public.record_inventory_movement(
        r.variant_id, -v_sell, 'sale', public.order_ref(p_order_id), null, p_order_id, null, r.held);
    elsif r.held > 0 then
      -- nothing to sell, but give the hold back
      perform public.release_reservation_row(
        (select id from public.stock_reservations where order_id = p_order_id and variant_id = r.variant_id), 'released');
    end if;
  end loop;

  update public.stock_reservations set status = 'consumed', released_at = now()
  where order_id = p_order_id and status = 'active';

  if v_user is not null then
    delete from public.cart_items c
    using public.order_items oi
    where oi.order_id = p_order_id
      and c.user_id = v_user
      and (c.variant_id = oi.variant_id or (oi.variant_id is null and c.product_id = oi.product_id));
  end if;

  return v_conflict;
end;
$$;
revoke execute on function public.sell_order_stock(uuid, boolean) from public, anon, authenticated;
grant  execute on function public.sell_order_stock(uuid, boolean) to service_role;

-- Kept for compatibility; now goes through the ledger.
create or replace function public.apply_order_stock(p_order_id uuid, p_strict boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conflict boolean;
begin
  v_conflict := public.sell_order_stock(p_order_id, p_strict);
  if v_conflict then
    update public.orders set stock_conflict = true where id = p_order_id;
  end if;
end;
$$;
revoke execute on function public.apply_order_stock(uuid, boolean) from public, anon, authenticated;
grant  execute on function public.apply_order_stock(uuid, boolean) to service_role;

-- Cash on Delivery: accept the order (strict stock check → sale), clear the bag.
create or replace function public.place_cod_order(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order % not found', p_order_id;
  end if;
  if v_order.payment_provider is distinct from 'cod' then
    raise exception 'Order % is not a COD order', p_order_id;
  end if;
  if v_order.status::text <> 'pending' then
    return false;  -- already placed (idempotent)
  end if;

  perform public.release_expired_reservations();
  perform public.sell_order_stock(p_order_id, true);
  update public.orders set status = 'confirmed', payment_method = 'cod' where id = p_order_id;
  return true;
end;
$$;
revoke execute on function public.place_cod_order(uuid) from public, anon, authenticated;
grant  execute on function public.place_cod_order(uuid) to service_role;

-- Razorpay payment confirmed (webhook or browser verify): reservation → sale.
create or replace function public.confirm_order_payment(
  p_order_id       uuid,
  p_provider       text,
  p_amount         integer,
  p_currency       text,
  p_payment_ref    text,
  p_payment_method text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order    public.orders%rowtype;
  v_conflict boolean;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order % not found', p_order_id;
  end if;
  if v_order.payment_status = 'paid' then
    return false;
  end if;
  if p_provider <> 'razorpay' or v_order.payment_provider is distinct from p_provider then
    raise exception 'Payment provider mismatch for order %', p_order_id;
  end if;
  if v_order.total_cents <> p_amount or lower(v_order.currency) <> lower(p_currency) then
    raise exception 'Amount/currency mismatch for order %', p_order_id;
  end if;

  update public.orders
  set status              = 'paid',
      payment_status      = 'paid',
      paid_at             = now(),
      payment_method      = p_payment_method,
      razorpay_payment_id = p_payment_ref
  where id = p_order_id;

  v_conflict := public.sell_order_stock(p_order_id, false);
  if v_conflict then
    update public.orders set stock_conflict = true where id = p_order_id;
  end if;
  return true;
end;
$$;
revoke execute on function public.confirm_order_payment(uuid, text, integer, text, text, text) from public, anon, authenticated;
grant  execute on function public.confirm_order_payment(uuid, text, integer, text, text, text) to service_role;

-- A delivered order is never cancelled: record a return instead.
create or replace function public.guard_order_cancel()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status::text = 'cancelled' and old.status::text = 'delivered' then
    raise exception 'A delivered order cannot be cancelled. Record a return instead.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists guard_order_cancel on public.orders;
create trigger guard_order_cancel
  before update of status on public.orders
  for each row
  when (old.status is distinct from new.status)
  execute function public.guard_order_cancel();

-- Cancelled before shipping → put back exactly what the order sold (read from
-- the ledger, so it can never restock twice) and drop any hold.
-- Cancelled after shipping → the parcel is in transit: record a return when it arrives.
create or replace function public.restock_on_cancel()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  if new.status::text <> 'cancelled' then
    return null;
  end if;

  perform public.release_order_reservations(new.id);

  if old.status::text in ('shipped', 'delivered') then
    return null;
  end if;

  for r in
    select m.variant_id, -sum(m.quantity)::integer as net
    from public.inventory_movements m
    where m.order_id = new.id and m.type in ('sale', 'cancellation')
    group by m.variant_id
    having -sum(m.quantity) > 0
    order by m.variant_id
  loop
    perform public.record_inventory_movement(
      r.variant_id, r.net, 'cancellation', public.order_ref(new.id), 'Order cancelled', new.id, (select auth.uid()));
  end loop;
  return null;
end;
$$;

drop trigger if exists restock_on_cancel on public.orders;
create trigger restock_on_cancel
  after update of status on public.orders
  for each row
  when (old.status is distinct from new.status)
  execute function public.restock_on_cancel();

-- ---------------------------------------------------------------------------
-- 7. Returns
-- ---------------------------------------------------------------------------
create table if not exists public.order_returns (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references public.orders (id) on delete restrict,
  order_item_id uuid not null references public.order_items (id) on delete restrict,
  variant_id    uuid not null references public.product_variants (id) on delete restrict,
  quantity      integer not null check (quantity > 0),
  status        text not null default 'pending' check (status in ('pending', 'restocked', 'damaged')),
  note          text check (length(note) <= 500),
  decision_note text check (length(decision_note) <= 500),
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  processed_by  uuid references public.profiles (id) on delete set null,
  processed_at  timestamptz
);
create index if not exists order_returns_status_idx    on public.order_returns (status, created_at desc);
create index if not exists order_returns_order_idx     on public.order_returns (order_id);
create index if not exists order_returns_item_idx      on public.order_returns (order_item_id);
create index if not exists order_returns_variant_idx   on public.order_returns (variant_id);
create index if not exists order_returns_created_idx   on public.order_returns (created_by);
create index if not exists order_returns_processed_idx on public.order_returns (processed_by);

-- Staff/admin: the parcel came back. Shipped or delivered orders only.
create or replace function public.create_return(p_order_item_id uuid, p_quantity integer, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item    public.order_items%rowtype;
  v_status  text;
  v_variant uuid;
  v_already integer;
  v_sold    integer;
  v_id      uuid;
begin
  if not (select public.is_staff()) then
    raise exception 'Only the shop team can record returns' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity < 1 then
    raise exception 'Return at least one piece' using errcode = '22023';
  end if;

  select * into v_item from public.order_items where id = p_order_item_id;
  if not found then
    raise exception 'Order line not found' using errcode = 'P0002';
  end if;
  select status::text into v_status from public.orders where id = v_item.order_id for update;
  if v_status not in ('shipped', 'delivered', 'cancelled') then
    raise exception 'Only shipped or delivered orders can be returned (this one is %).', v_status using errcode = 'P0001';
  end if;

  v_variant := coalesce(v_item.variant_id,
    (select v2.id from public.product_variants v2 where v2.product_id = v_item.product_id
     order by v2.sort_order, v2.created_at limit 1));
  if v_variant is null then
    raise exception 'This bag no longer exists in the catalogue' using errcode = 'P0002';
  end if;

  -- Never more than the line, nor more than the ledger says this order still has out
  -- (a cancellation before shipping already put the stock back).
  select coalesce(sum(quantity), 0) into v_already from public.order_returns where order_item_id = p_order_item_id;
  select least(v_item.quantity, -coalesce(sum(m.quantity), 0))::integer into v_sold
  from public.inventory_movements m
  where m.order_id = v_item.order_id and m.variant_id = v_variant and m.type in ('sale', 'cancellation');
  if v_already + p_quantity > v_sold then
    raise exception 'return_exceeds_sold: % of % already returned', v_already, greatest(v_sold, 0) using errcode = 'P0001';
  end if;

  insert into public.order_returns (order_id, order_item_id, variant_id, quantity, note, created_by)
  values (v_item.order_id, p_order_item_id, v_variant, p_quantity, nullif(btrim(p_note), ''), (select auth.uid()))
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.create_return(uuid, integer, text) from public, anon;
grant  execute on function public.create_return(uuid, integer, text) to authenticated, service_role;

-- Staff/admin decide: 'restock' (back on sale) or 'damaged' (written off, no stock change).
create or replace function public.process_return(p_return_id uuid, p_decision text, p_note text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.order_returns%rowtype;
begin
  if not (select public.is_staff()) then
    raise exception 'Only the shop team can process returns' using errcode = '42501';
  end if;
  if p_decision not in ('restock', 'damaged') then
    raise exception 'Choose restock or damaged' using errcode = '22023';
  end if;
  select * into r from public.order_returns where id = p_return_id for update;
  if not found then
    raise exception 'Return not found' using errcode = 'P0002';
  end if;
  if r.status <> 'pending' then
    raise exception 'This return was already processed (%).', r.status using errcode = 'P0001';
  end if;

  if p_decision = 'restock' then
    perform public.record_inventory_movement(
      r.variant_id, r.quantity, 'return_restock', 'Return ' || public.order_ref(r.order_id),
      nullif(btrim(p_note), ''), r.order_id, (select auth.uid()), 0, r.id);
  end if;

  update public.order_returns
  set status = case when p_decision = 'restock' then 'restocked' else 'damaged' end,
      decision_note = nullif(btrim(p_note), ''),
      processed_by = (select auth.uid()),
      processed_at = now()
  where id = p_return_id;
  return case when p_decision = 'restock' then 'restocked' else 'damaged' end;
end;
$$;
revoke execute on function public.process_return(uuid, text, text) from public, anon;
grant  execute on function public.process_return(uuid, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 8. Receive / adjust / count / write off (shop team)
-- ---------------------------------------------------------------------------
create or replace function public.receive_stock(p_variant_id uuid, p_quantity integer, p_delivery_note text, p_reason text default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_staff()) then
    raise exception 'Only the shop team can receive stock' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 100000 then
    raise exception 'Enter how many pieces arrived (1 or more)' using errcode = '22023';
  end if;
  if p_delivery_note is null or length(btrim(p_delivery_note)) < 2 then
    raise exception 'A delivery note / supplier reference is required' using errcode = '22023';
  end if;
  return public.record_inventory_movement(
    p_variant_id, p_quantity, 'purchase_receipt', p_delivery_note, p_reason, null, (select auth.uid()));
end;
$$;
revoke execute on function public.receive_stock(uuid, integer, text, text) from public, anon;
grant  execute on function public.receive_stock(uuid, integer, text, text) to authenticated, service_role;

-- Staff may move up to staff_adjust_limit pieces per adjustment; admins any amount.
create or replace function public.assert_adjust_allowed(p_delta integer)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit integer;
begin
  if not (select public.is_staff()) then
    raise exception 'Only the shop team can adjust stock' using errcode = '42501';
  end if;
  if (select public.is_admin()) then
    return;
  end if;
  select staff_adjust_limit into v_limit from public.store_settings where id;
  if abs(p_delta) > coalesce(v_limit, 5) then
    raise exception 'adjust_limit: Staff can adjust up to % pieces at a time. Ask an admin for larger changes.', coalesce(v_limit, 5)
      using errcode = '42501';
  end if;
end;
$$;
revoke execute on function public.assert_adjust_allowed(integer) from public, anon, authenticated;

create or replace function public.adjust_stock(p_variant_id uuid, p_delta integer, p_reason text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_delta is null or p_delta = 0 then
    raise exception 'The adjustment must add or remove at least one piece' using errcode = '22023';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 3 then
    raise exception 'A reason is required for every adjustment' using errcode = '22023';
  end if;
  perform public.assert_adjust_allowed(p_delta);
  return public.record_inventory_movement(
    p_variant_id, p_delta, 'adjustment', null, p_reason, null, (select auth.uid()));
end;
$$;
revoke execute on function public.adjust_stock(uuid, integer, text) from public, anon;
grant  execute on function public.adjust_stock(uuid, integer, text) to authenticated, service_role;

-- Weekly count: enter what is on the shelf; the difference becomes an adjustment.
create or replace function public.count_stock(p_variant_id uuid, p_counted integer, p_reason text default 'Weekly stock count')
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_on_hand integer;
begin
  if p_counted is null or p_counted < 0 then
    raise exception 'Enter the number of pieces counted (0 or more)' using errcode = '22023';
  end if;
  select stock_on_hand into v_on_hand from public.product_variants where id = p_variant_id for update;
  if not found then
    raise exception 'Unknown colour' using errcode = 'P0002';
  end if;
  if p_counted = v_on_hand then
    if not (select public.is_staff()) then
      raise exception 'Only the shop team can count stock' using errcode = '42501';
    end if;
    return v_on_hand;  -- matches: nothing to record
  end if;
  return public.adjust_stock(p_variant_id, p_counted - v_on_hand,
    coalesce(nullif(btrim(p_reason), ''), 'Weekly stock count') || format(' (counted %s, system said %s)', p_counted, v_on_hand));
end;
$$;
revoke execute on function public.count_stock(uuid, integer, text) from public, anon;
grant  execute on function public.count_stock(uuid, integer, text) to authenticated, service_role;

-- Pieces damaged in storage (not from a return).
create or replace function public.write_off_damaged(p_variant_id uuid, p_quantity integer, p_reason text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_quantity is null or p_quantity < 1 then
    raise exception 'Write off at least one piece' using errcode = '22023';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 3 then
    raise exception 'A reason is required' using errcode = '22023';
  end if;
  perform public.assert_adjust_allowed(-p_quantity);
  return public.record_inventory_movement(
    p_variant_id, -p_quantity, 'damaged', null, p_reason, null, (select auth.uid()));
end;
$$;
revoke execute on function public.write_off_damaged(uuid, integer, text) from public, anon;
grant  execute on function public.write_off_damaged(uuid, integer, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 9. Audit log
-- ---------------------------------------------------------------------------
create table if not exists public.audit_log (
  id         bigint generated always as identity primary key,
  actor      uuid references public.profiles (id) on delete set null,
  action     text not null check (length(action) <= 60),
  entity     text not null check (length(entity) <= 60),
  entity_id  text,
  details    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_log_created_idx on public.audit_log (created_at desc);
create index if not exists audit_log_entity_idx  on public.audit_log (entity, entity_id);
create index if not exists audit_log_actor_idx   on public.audit_log (actor);

-- Generic row-change logger. TG_ARGV = the columns worth recording.
create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  o  jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n  jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  k  text;
  ch jsonb := '{}'::jsonb;
begin
  if tg_op = 'UPDATE' then
    foreach k in array tg_argv loop
      if o -> k is distinct from n -> k then
        ch := ch || jsonb_build_object(k, jsonb_build_object('from', o -> k, 'to', n -> k));
      end if;
    end loop;
    if ch = '{}'::jsonb then
      return null;
    end if;
  else
    foreach k in array tg_argv loop
      ch := ch || jsonb_build_object(k, coalesce(n, o) -> k);
    end loop;
  end if;
  insert into public.audit_log (actor, action, entity, entity_id, details)
  values ((select auth.uid()), lower(tg_op), tg_table_name, coalesce(n, o) ->> 'id', ch);
  return null;
end;
$$;

drop trigger if exists audit_products on public.products;
create trigger audit_products after insert or update or delete on public.products
  for each row execute function public.audit_row_change('name', 'slug', 'price_inr_paise', 'is_active', 'is_featured', 'category_id');

drop trigger if exists audit_product_variants on public.product_variants;
create trigger audit_product_variants after insert or update or delete on public.product_variants
  for each row execute function public.audit_row_change('product_id', 'colour_name', 'sku', 'price_inr_paise', 'is_active');

drop trigger if exists audit_store_settings on public.store_settings;
create trigger audit_store_settings after update on public.store_settings
  for each row execute function public.audit_row_change('low_stock_threshold', 'staff_adjust_limit', 'reservation_minutes');

drop trigger if exists audit_profiles_role on public.profiles;
create trigger audit_profiles_role after update of role on public.profiles
  for each row execute function public.audit_row_change('role', 'email');

drop trigger if exists audit_orders_status on public.orders;
create trigger audit_orders_status after update of status, payment_status on public.orders
  for each row execute function public.audit_row_change('status', 'payment_status');

drop trigger if exists audit_reviews on public.reviews;
create trigger audit_reviews after update of status or delete on public.reviews
  for each row execute function public.audit_row_change('status', 'product_id');

-- Server-side events with no row change of their own (e.g. a CSV export).
create or replace function public.log_admin_action(p_action text, p_entity text, p_entity_id text default null, p_details jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_staff()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  insert into public.audit_log (actor, action, entity, entity_id, details)
  values ((select auth.uid()), left(p_action, 60), left(p_entity, 60), p_entity_id, coalesce(p_details, '{}'::jsonb));
end;
$$;
revoke execute on function public.log_admin_action(text, text, text, jsonb) from public, anon;
grant  execute on function public.log_admin_action(text, text, text, jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 10. Row Level Security
-- ---------------------------------------------------------------------------
alter table public.store_settings      enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.stock_alerts        enable row level security;
alter table public.stock_reservations  enable row level security;
alter table public.order_returns       enable row level security;
alter table public.audit_log           enable row level security;

-- Read-only to the shop team; every write goes through the functions above.
revoke all on public.store_settings, public.inventory_movements, public.stock_alerts,
              public.stock_reservations, public.order_returns, public.audit_log from anon, authenticated;
grant select on public.store_settings, public.inventory_movements, public.stock_alerts,
                public.stock_reservations, public.order_returns, public.audit_log to authenticated;
grant update (low_stock_threshold, staff_adjust_limit, reservation_minutes) on public.store_settings to authenticated;
grant all on public.store_settings, public.inventory_movements, public.stock_alerts,
             public.stock_reservations, public.order_returns, public.audit_log to service_role;

drop policy if exists "settings_staff_read" on public.store_settings;
create policy "settings_staff_read" on public.store_settings
  for select to authenticated using ((select public.is_staff()));
drop policy if exists "settings_admin_update" on public.store_settings;
create policy "settings_admin_update" on public.store_settings
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "movements_staff_read" on public.inventory_movements;
create policy "movements_staff_read" on public.inventory_movements
  for select to authenticated using ((select public.is_staff()));

drop policy if exists "alerts_staff_read" on public.stock_alerts;
create policy "alerts_staff_read" on public.stock_alerts
  for select to authenticated using ((select public.is_staff()));

drop policy if exists "reservations_staff_read" on public.stock_reservations;
create policy "reservations_staff_read" on public.stock_reservations
  for select to authenticated using ((select public.is_staff()));

drop policy if exists "returns_staff_read" on public.order_returns;
create policy "returns_staff_read" on public.order_returns
  for select to authenticated using ((select public.is_staff()));

drop policy if exists "audit_admin_read" on public.audit_log;
create policy "audit_admin_read" on public.audit_log
  for select to authenticated using ((select public.is_admin()));

-- Staff see the whole catalogue (incl. hidden bags) but cannot write it.
drop policy if exists "products_select_active_or_admin" on public.products;
create policy "products_select_active_or_admin" on public.products
  for select to anon, authenticated
  using (is_active or (select public.is_staff()));

drop policy if exists "variants_select_active_or_admin" on public.product_variants;
create policy "variants_select_active_or_admin" on public.product_variants
  for select to anon, authenticated
  using (
    (is_active and exists (select 1 from public.products p where p.id = product_id and p.is_active))
    or (select public.is_staff())
  );
-- (variants_admin_write stays admin-only: prices, SKUs, colours.)

-- Staff read every order and line; only admins change an order's status.
drop policy if exists "orders_select_own_or_admin" on public.orders;
create policy "orders_select_own_or_admin" on public.orders
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff()));

drop policy if exists "order_items_select_own_or_admin" on public.order_items;
create policy "order_items_select_own_or_admin" on public.order_items
  for select to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id
        and (o.user_id = (select auth.uid()) or (select public.is_staff()))
    )
  );

-- The shop team can see each other's names (for history); not customers'.
drop policy if exists "profiles_staff_read_team" on public.profiles;
create policy "profiles_staff_read_team" on public.profiles
  for select to authenticated
  using (role::text in ('admin', 'staff') and (select public.is_staff()));

-- ---------------------------------------------------------------------------
-- 11. Release expired holds every minute (pg_cron, when available)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('yalune-release-expired-reservations', '* * * * *',
                          'select public.release_expired_reservations()');
  end if;
exception when others then
  raise notice 'pg_cron not scheduled (%). Expired holds are still released at every checkout.', sqlerrm;
end $$;

-- ---------------------------------------------------------------------------
-- 12. Trigger-only functions are never called through the API (triggers still fire)
-- ---------------------------------------------------------------------------
revoke execute on function public.audit_row_change()    from public, anon, authenticated;
revoke execute on function public.guard_variant_stock() from public, anon, authenticated;
revoke execute on function public.restock_on_cancel()   from public, anon, authenticated;
revoke execute on function public.sync_product_stock()  from public, anon, authenticated;
revoke execute on function public.handle_new_user()     from public, anon, authenticated;
revoke execute on function public.suggest_sku(uuid, text, uuid) from public, anon;

-- =============================================================================
-- Checks (run separately):
--   select * from public.inventory_ledger_mismatches();   -- expect no rows
--   select sku, stock_on_hand, reserved_quantity from public.product_variants order by sku;
--   update public.product_variants set stock_on_hand = 99;  -- expect: error
-- Make someone staff:  update public.profiles set role = 'staff' where email = '…';
-- =============================================================================
