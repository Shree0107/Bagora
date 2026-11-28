-- =============================================================================
-- YALUNE — 08_remove_france.sql
-- India only: removes everything left from the France market (EUR orders,
-- EUR prices, French texts, Stripe columns, the 'fr' market value).
-- Run AFTER 01–07, in the Supabase SQL Editor. Safe to re-run.
-- ⚠️ Deletes the old France/EUR orders permanently.
-- =============================================================================

-- 1. France / EUR orders (their order_items are removed by ON DELETE CASCADE)
delete from public.orders where market::text = 'fr' or currency <> 'inr';

-- 2. Constraints that mention France or Stripe
alter table public.orders drop constraint if exists orders_market_currency_check;
alter table public.orders drop constraint if exists orders_market_provider_check;
alter table public.orders drop constraint if exists orders_payment_provider_check;
alter table public.orders drop constraint if exists orders_language_check;

-- 3. Payment confirmation: Razorpay only (no Stripe branch)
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
  v_order public.orders%rowtype;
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

  perform public.apply_order_stock(p_order_id, false);
  return true;
end;
$$;
revoke execute on function public.confirm_order_payment(uuid, text, integer, text, text, text) from public, anon, authenticated;
grant  execute on function public.confirm_order_payment(uuid, text, integer, text, text, text) to service_role;

-- 4. France / Stripe columns
alter table public.orders     drop column if exists stripe_session_id;
alter table public.orders     drop column if exists stripe_payment_intent_id;
alter table public.products   drop column if exists price_cents;
alter table public.products   drop column if exists name_fr;
alter table public.products   drop column if exists description_fr;
alter table public.categories drop column if exists name_fr;
alter table public.categories drop column if exists description_fr;

-- 5. Market enum: India only
do $$
begin
  if exists (
    select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
    where t.typname = 'market' and t.typnamespace = 'public'::regnamespace and e.enumlabel = 'fr'
  ) then
    create type public.market_new as enum ('in');
    alter table public.orders alter column market drop default;
    alter table public.orders alter column market type public.market_new using market::text::public.market_new;
    drop type public.market;
    alter type public.market_new rename to market;
  end if;
end $$;
alter table public.orders alter column market set default 'in';
alter table public.orders alter column currency set default 'inr';
create index if not exists orders_market_created_idx on public.orders (market, created_at desc);

-- 6. India-only rules for every order
do $$ begin
  alter table public.orders add constraint orders_india_check
    check (market = 'in' and currency = 'inr');
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.orders add constraint orders_payment_provider_check
    check (payment_provider is null or payment_provider in ('razorpay', 'cod'));
exception when duplicate_object then null; end $$;

update public.orders set language = 'en' where language <> 'en';
alter table public.orders alter column language set default 'en';
do $$ begin
  alter table public.orders add constraint orders_language_check check (language = 'en');
exception when duplicate_object then null; end $$;
