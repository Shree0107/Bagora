select c.relname as table_name, a.attname as column_name, col_description(c.oid, a.attnum) as comment
from pg_attribute a join pg_class c on c.oid = a.attrelid
where c.relnamespace = 'public'::regnamespace and a.attnum > 0
  and a.attname in ('subtotal_cents', 'total_cents', 'unit_price_cents', 'stock', 'market', 'language')
order by 1, 2;
