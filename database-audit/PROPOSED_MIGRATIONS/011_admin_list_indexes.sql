-- 011 · P3 · Indexes for the admin lists as order volume grows. Run each statement on its own (CONCURRENTLY).
-- Data impact: none. App impact: none.
create index concurrently if not exists orders_created_idx         on public.orders (created_at desc);
create index concurrently if not exists orders_status_created_idx  on public.orders (status, created_at desc);
create index concurrently if not exists contact_messages_inbox_idx on public.contact_messages (handled, created_at desc);

-- Removal candidates: DO NOT run without explicit approval (see DATABASE_CLEANUP_PLAN.md, R1–R3).
-- drop index concurrently public.orders_market_created_idx;  -- market holds a single value
-- drop index concurrently public.orders_status_idx;          -- superseded by orders_status_created_idx
-- drop index concurrently public.cart_items_user_idx;        -- covered by cart_items_user_variant_key
