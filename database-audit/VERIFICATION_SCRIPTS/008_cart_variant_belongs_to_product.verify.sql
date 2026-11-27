-- Before applying: must be 0.
select count(*) from public.cart_items c
join public.product_variants v on v.id = c.variant_id
where v.product_id <> c.product_id;

-- After applying: expect both constraints, convalidated = true.
select conname, convalidated from pg_constraint
where conname in ('cart_items_variant_product_fkey', 'product_variants_id_product_key');
