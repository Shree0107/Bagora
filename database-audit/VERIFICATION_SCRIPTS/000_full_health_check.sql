-- Read-only health check. Safe to run any time. Every "bad_*" value should be 0.
select 'bad_products_negative_price' as check_name, count(*) as n from public.products where price_inr_paise < 0
union all select 'bad_active_without_price', count(*) from public.products where is_active and price_inr_paise is null
union all select 'bad_products_without_variant', count(*) from public.products p
  where not exists (select 1 from public.product_variants v where v.product_id = p.id)
union all select 'bad_stock_out_of_sync', count(*) from public.products p
  where p.stock <> coalesce((select sum(stock) from public.product_variants v where v.product_id = p.id and v.is_active), 0)
union all select 'bad_negative_variant_stock', count(*) from public.product_variants where stock < 0
union all select 'bad_cart_variant_other_product', count(*) from public.cart_items c
  join public.product_variants v on v.id = c.variant_id where v.product_id <> c.product_id
union all select 'bad_image_variant_other_product', count(*) from public.product_images i
  join public.product_variants v on v.id = i.variant_id where v.product_id <> i.product_id
union all select 'bad_order_subtotal_mismatch', count(*) from public.orders o
  where o.subtotal_cents <> coalesce((select sum(unit_price_cents * quantity) from public.order_items i where i.order_id = o.id), 0)
union all select 'bad_order_total_formula', count(*) from public.orders
  where total_cents <> subtotal_cents + shipping_cents - discount_cents
union all select 'bad_orders_without_items', count(*) from public.orders o
  where not exists (select 1 from public.order_items i where i.order_id = o.id)
union all select 'bad_dup_razorpay_payment', count(*) from (
  select razorpay_payment_id from public.orders where razorpay_payment_id is not null group by 1 having count(*) > 1) d
union all select 'bad_paid_without_paid_at', count(*) from public.orders where payment_status = 'paid' and paid_at is null
union all select 'bad_non_india_orders', count(*) from public.orders where currency <> 'inr'
union all select 'bad_auth_users_without_profile', count(*) from auth.users u
  where not exists (select 1 from public.profiles p where p.id = u.id)
union all select 'info_pending_online_orders_older_24h', count(*) from public.orders
  where status = 'pending' and created_at < now() - interval '24 hours'
union all select 'info_variants_without_sku', count(*) from public.product_variants where sku is null
union all select 'info_rate_limit_rows_older_1d', count(*) from public.rate_limits where window_start < now() - interval '1 day';
