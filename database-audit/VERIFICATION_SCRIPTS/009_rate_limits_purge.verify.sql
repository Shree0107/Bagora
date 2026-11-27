-- Rows the purge would remove (expired counters only):
select count(*) from public.rate_limits where window_start < now() - interval '1 day';
-- Function exists and only service_role can run it:
select a.grantee::regrole from pg_proc p, aclexplode(p.proacl) a
where p.oid = 'public.purge_rate_limits()'::regprocedure and a.privilege_type = 'EXECUTE';
