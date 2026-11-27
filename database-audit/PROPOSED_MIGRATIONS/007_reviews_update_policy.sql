-- 007 · P2 · A buyer must not be able to move their review onto a product they did not buy.
-- Replaces the policy with the same rules plus has_purchased(product_id) for non-admins.
-- Data impact: none. App impact: none (the app never changes product_id on a review).
begin;
drop policy if exists "reviews_update_own_or_admin" on public.reviews;
create policy "reviews_update_own_or_admin" on public.reviews
  for update to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()))
  with check (
    (user_id = (select auth.uid()) and status = 'published' and public.has_purchased(product_id))
    or (select public.is_admin())
  );
commit;
