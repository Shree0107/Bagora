alter table public.cart_items drop constraint if exists cart_items_variant_product_fkey;
alter table public.product_variants drop constraint if exists product_variants_id_product_key;
