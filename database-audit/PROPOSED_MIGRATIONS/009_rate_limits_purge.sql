-- 009 · P2 · Keep rate_limits small. Rows older than 1 day are never needed (limit windows are minutes long).
-- Adds an index and a service_role-only purge function.
-- Data impact: the function deletes only EXPIRED limiter counters, and only when run. Never customer or order data.
-- App impact: none.
create index if not exists rate_limits_window_start_idx on public.rate_limits (window_start);

create or replace function public.purge_rate_limits()
returns integer
language sql
security definer
set search_path = ''
as $fn$
  with d as (
    delete from public.rate_limits where window_start < now() - interval '1 day' returning 1
  )
  select count(*)::int from d;
$fn$;

revoke execute on function public.purge_rate_limits() from public, anon, authenticated;
grant  execute on function public.purge_rate_limits() to service_role;

-- Optional daily schedule (enable the pg_cron extension first: Dashboard → Database → Extensions):
-- select cron.schedule('purge-rate-limits', '17 3 * * *', 'select public.purge_rate_limits()');
