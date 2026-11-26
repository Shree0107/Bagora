-- =============================================================================
-- VÉRANE — 09_restock_on_cancel.sql
-- Returns stock to each colour when an order that already took stock is
-- cancelled (a confirmed COD order, or a paid / shipped order).
-- Run AFTER 01–08, in the Supabase SQL Editor. Safe to re-run.
--
-- Stock is taken: COD → when placed (status 'confirmed'); online → when paid.
-- A 'pending' order never took stock, so cancelling it changes nothing.
-- Refunds for paid orders are still issued in the Razorpay dashboard.
-- =============================================================================

create or replace function public.restock_on_cancel()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status::text = 'cancelled'
     and old.status::text in ('confirmed', 'paid', 'shipped') then
    update public.product_variants v
    set stock = v.stock + q.qty
    from (
      select s.vid, sum(s.qty)::int as qty
      from (
        select coalesce(oi.variant_id,
                 (select v2.id from public.product_variants v2
                  where v2.product_id = oi.product_id order by v2.sort_order, v2.created_at limit 1)) as vid,
               oi.quantity as qty
        from public.order_items oi
        where oi.order_id = new.id
      ) s
      where s.vid is not null
      group by s.vid
    ) q
    where v.id = q.vid;
  end if;
  return null;
end;
$$;

drop trigger if exists restock_on_cancel on public.orders;
create trigger restock_on_cancel
  after update of status on public.orders
  for each row
  when (old.status is distinct from new.status)
  execute function public.restock_on_cancel();

-- A cancelled COD order was never paid: mark its payment cancelled too.
create or replace function public.cod_cancel_payment_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status::text = 'cancelled' and new.payment_provider = 'cod' and new.payment_status = 'pending' then
    new.payment_status := 'cancelled';
  end if;
  return new;
end;
$$;

drop trigger if exists cod_cancel_payment_status on public.orders;
create trigger cod_cancel_payment_status
  before update of status on public.orders
  for each row
  when (old.status is distinct from new.status)
  execute function public.cod_cancel_payment_status();
