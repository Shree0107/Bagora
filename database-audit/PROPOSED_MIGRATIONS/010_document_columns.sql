-- 010 · P3 · Document conventions with column comments. Comments only: no data or app impact.
-- The *_cents columns hold PAISE (₹1 = 100). Renaming them would break the app, so they are documented instead.
comment on column public.orders.subtotal_cents        is 'Subtotal in INR paise (₹1 = 100). Name kept for compatibility.';
comment on column public.orders.shipping_cents        is 'Shipping in INR paise.';
comment on column public.orders.discount_cents        is 'Prepaid (online payment) discount in INR paise, already subtracted from total.';
comment on column public.orders.tax_cents             is 'GST included in total, INR paise.';
comment on column public.orders.total_cents           is 'Amount charged in INR paise = subtotal + shipping - discount.';
comment on column public.order_items.unit_price_cents is 'Unit price at purchase time, INR paise, GST included.';
comment on column public.products.stock               is 'Denormalised sum of active product_variants.stock, kept by trigger sync_product_stock. Edit stock on variants.';
comment on column public.orders.market                is 'Always in (India) since 08_remove_france.sql; kept for compatibility.';
comment on column public.orders.language              is 'Always en since 08_remove_france.sql; kept for compatibility.';
