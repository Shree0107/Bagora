-- 004 · P2 · Stop exposing trigger-only SECURITY DEFINER functions at /rest/v1/rpc (Supabase advisor WARN).
-- Triggers keep working: a trigger runs as the table owner, it doesn't need the caller's EXECUTE right.
-- is_admin() is intentionally NOT changed: anon/authenticated RLS policies call it.
-- has_purchased() stays callable by authenticated (reviews INSERT policy) but not anon.
-- Data impact: none. App impact: none (the app never calls these via RPC).
revoke execute on function public.handle_new_user()           from public, anon, authenticated;
revoke execute on function public.sync_product_stock()        from public, anon, authenticated;
revoke execute on function public.restock_on_cancel()         from public, anon, authenticated;
revoke execute on function public.set_updated_at()            from public, anon, authenticated;
revoke execute on function public.protect_order_fields()      from public, anon, authenticated;
revoke execute on function public.protect_profile_role()      from public, anon, authenticated;
revoke execute on function public.cod_cancel_payment_status() from public, anon, authenticated;
revoke execute on function public.has_purchased(uuid)         from public, anon;
grant  execute on function public.has_purchased(uuid)         to authenticated;
