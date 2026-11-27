-- Expect with_check to contain has_purchased(product_id).
select policyname, with_check from pg_policies
where schemaname = 'public' and tablename = 'reviews' and policyname = 'reviews_update_own_or_admin';
