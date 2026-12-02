-- =============================================================================
-- YALUNE — 13_security_hardening.sql
-- Run AFTER 01–12. Safe to re-run. Changes no data.
--
--  1. The API roles (anon = visitors, authenticated = signed-in users) lose
--     TRUNCATE / REFERENCES / TRIGGER on every table, now and for future
--     tables. TRUNCATE is not governed by Row Level Security; the site never
--     needs any of the three. SELECT/INSERT/UPDATE/DELETE stay governed by RLS.
--  2. A customer can only edit a review on a bag they actually bought (they
--     could previously move their review onto another product).
--  3. One Razorpay payment can only ever be attached to one order.
-- =============================================================================

-- 1. No TRUNCATE / REFERENCES / TRIGGER for the API roles
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;

-- 2. Reviews: editing keeps the "verified buyer" rule
drop policy if exists "reviews_update_own_or_admin" on public.reviews;
create policy "reviews_update_own_or_admin" on public.reviews
  for update to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()))
  with check (
    (user_id = (select auth.uid()) and status = 'published' and public.has_purchased(product_id))
    or (select public.is_admin())
  );

-- 3. A payment id belongs to at most one order
create unique index if not exists orders_razorpay_payment_id_key
  on public.orders (razorpay_payment_id) where razorpay_payment_id is not null;

-- =============================================================================
-- Check (run separately) — expect no rows:
--   select table_name, grantee, privilege_type from information_schema.role_table_grants
--   where table_schema = 'public' and grantee in ('anon', 'authenticated')
--     and privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER');
-- =============================================================================
