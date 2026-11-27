-- 002 · P2 · Index the reviews.user_id foreign key (Supabase advisor: unindexed FK).
-- Data impact: none. App impact: none. Run on its own (CONCURRENTLY can't run inside a transaction).
create index concurrently if not exists reviews_user_idx on public.reviews (user_id);
