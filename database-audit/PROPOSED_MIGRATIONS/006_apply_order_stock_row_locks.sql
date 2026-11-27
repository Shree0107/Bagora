-- 006 · P1 · Prevent overselling when two orders race for the last piece.
-- Problem: apply_order_stock() checks stock (COD, p_strict = true) and then decrements it, without
-- locking the variant rows. Two concurrent COD orders for the last bag can both pass the check;
-- the decrement then floors at 0 and the shop has sold a bag it doesn't have.
-- Fix: lock the affected variant rows (FOR UPDATE, in a stable id order to avoid deadlocks) before
-- the check, for both COD and online payments. Same signature, same grants, same behaviour otherwise.
-- Data impact: none. App impact: none (callers unchanged). Lock: row locks for the length of one order.
create or replace function public.apply_order_stock(p_order_id uuid, p_strict boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_short text;
begin
  select user_id into v_user from public.orders where id = p_order_id;

  -- Lock every variant this order touches, in id order (deadlock-safe), before reading stock.
  perform 1
  from public.product_variants v
  where v.id in (
    select q.vid from (
    select s.vid, sum(s.qty)::int as qty
    from (
      select coalesce(oi.variant_id,
               (select v2.id from public.product_variants v2
                where v2.product_id = oi.product_id order by v2.sort_order, v2.created_at limit 1)) as vid,
             oi.quantity as qty
      from public.order_items oi
      where oi.order_id = p_order_id
    ) s
    where s.vid is not null
    group by s.vid
    ) q
  )
  order by v.id
  for update;

  -- COD: refuse if any colour no longer has enough stock.
  if p_strict then
    select string_agg(v.colour_name, ', ') into v_short
    from (
    select s.vid, sum(s.qty)::int as qty
    from (
      select coalesce(oi.variant_id,
               (select v2.id from public.product_variants v2
                where v2.product_id = oi.product_id order by v2.sort_order, v2.created_at limit 1)) as vid,
             oi.quantity as qty
      from public.order_items oi
      where oi.order_id = p_order_id
    ) s
    where s.vid is not null
    group by s.vid
    ) q
    join public.product_variants v on v.id = q.vid
    where v.stock < q.qty;
    if v_short is not null then
      raise exception 'insufficient_stock: %', v_short using errcode = 'P0001';
    end if;
  end if;

  -- Online payments (money already taken) never block: stock floors at zero.
  update public.product_variants v
  set stock = greatest(v.stock - q.qty, 0)
  from (
    select s.vid, sum(s.qty)::int as qty
    from (
      select coalesce(oi.variant_id,
               (select v2.id from public.product_variants v2
                where v2.product_id = oi.product_id order by v2.sort_order, v2.created_at limit 1)) as vid,
             oi.quantity as qty
      from public.order_items oi
      where oi.order_id = p_order_id
    ) s
    where s.vid is not null
    group by s.vid
  ) q
  where v.id = q.vid;

  if v_user is not null then
    delete from public.cart_items c
    using public.order_items oi
    where oi.order_id = p_order_id
      and c.user_id = v_user
      and (c.variant_id = oi.variant_id or (oi.variant_id is null and c.product_id = oi.product_id));
  end if;
end;
$$;
