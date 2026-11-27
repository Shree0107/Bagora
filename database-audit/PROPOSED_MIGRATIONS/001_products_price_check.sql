-- 001 · P1 · Restore the "price can't be negative" rule that migration 05 declared but the live DB lacks.
-- Data impact: none (0 rows violate it today). Lock: brief; NOT VALID adds it instantly, VALIDATE scans 7 rows.
-- App impact: none.
alter table public.products
  add constraint products_price_inr_paise_check
  check (price_inr_paise is null or price_inr_paise >= 0) not valid;
alter table public.products validate constraint products_price_inr_paise_check;
