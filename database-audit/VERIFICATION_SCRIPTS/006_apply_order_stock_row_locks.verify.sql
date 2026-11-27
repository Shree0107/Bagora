-- Definition contains the lock:
select position('for update' in pg_get_functiondef('public.apply_order_stock(uuid,boolean)'::regprocedure)) > 0 as has_lock;
-- Grants unchanged (expect postgres, service_role only):
select a.grantee::regrole from pg_proc p, aclexplode(p.proacl) a
where p.oid = 'public.apply_order_stock(uuid,boolean)'::regprocedure and a.privilege_type = 'EXECUTE';
-- Staging functional test: set a variant's stock to 1, place two COD orders for it at the same time
-- (two browser tabs) -> exactly one succeeds, the other gets "sold out", stock ends at 0.
