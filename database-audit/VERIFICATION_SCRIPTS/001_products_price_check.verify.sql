select conname, convalidated from pg_constraint where conname = 'products_price_inr_paise_check';  -- expect 1 row, true
select count(*) as violating from public.products where price_inr_paise < 0;                       -- expect 0
