-- =============================================================================
-- YALUNE — 10_products_price_check.sql  (applied to Bagora 2026-11-27, migration 20261127204456)
-- Price can never be negative. Safe to re-run.
-- =============================================================================
do $$ begin
  alter table public.products add constraint products_price_inr_paise_check
    check (price_inr_paise is null or price_inr_paise >= 0) not valid;
exception when duplicate_object then null; end $$;
alter table public.products validate constraint products_price_inr_paise_check;
