-- Expect: trigger functions executable only by postgres/service_role; has_purchased by authenticated too; is_admin unchanged.
select p.proname, array_agg(distinct a.grantee::regrole::text) as exec_by
from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
where p.pronamespace = 'public'::regnamespace and a.privilege_type = 'EXECUTE'
group by 1 order by 1;
-- Functional check (staging): sign up a user -> profile row created; update a variant's stock -> products.stock follows;
-- cancel a confirmed COD order -> stock returns.
