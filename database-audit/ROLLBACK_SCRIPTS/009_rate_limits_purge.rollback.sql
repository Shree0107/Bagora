-- select cron.unschedule('purge-rate-limits');   -- only if you scheduled it
drop function if exists public.purge_rate_limits();
drop index if exists public.rate_limits_window_start_idx;
