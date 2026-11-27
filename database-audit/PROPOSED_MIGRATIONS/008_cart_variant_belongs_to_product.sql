-- 008 · P3 · Enforce that a cart line's colour belongs to the same bag (today only the app ensures it).
-- Adds a composite unique key on product_variants and a composite FK from cart_items.
-- Data impact: none (0 mismatches today). NOT VALID + VALIDATE checks existing rows without blocking writes.
-- App impact: none. Run the CREATE INDEX statement on its own (CONCURRENTLY), then the rest.
create unique index concurrently if not exists product_variants_id_product_key
  on public.product_variants (id, product_id);

alter table public.product_variants
  add constraint product_variants_id_product_key unique using index product_variants_id_product_key;

alter table public.cart_items
  add constraint cart_items_variant_product_fkey
  foreign key (variant_id, product_id) references public.product_variants (id, product_id)
  on delete cascade not valid;

alter table public.cart_items validate constraint cart_items_variant_product_fkey;
