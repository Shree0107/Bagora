-- 005 · P2 · Remove privileges the app never needs from the API roles.
-- TRUNCATE is NOT governed by RLS; REFERENCES/TRIGGER are not used by clients.
-- SELECT/INSERT/UPDATE/DELETE are left exactly as they are (RLS keeps governing them).
-- Data impact: none. App impact: none.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
