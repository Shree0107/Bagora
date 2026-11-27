select indexname from pg_indexes where schemaname='public' and indexname='reviews_user_idx';  -- expect 1 row
