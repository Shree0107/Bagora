select indexname from pg_indexes
where indexname in ('orders_created_idx', 'orders_status_created_idx', 'contact_messages_inbox_idx');
-- At volume, this should use orders_status_created_idx:
explain select id from public.orders where status = 'paid' order by created_at desc limit 50;
