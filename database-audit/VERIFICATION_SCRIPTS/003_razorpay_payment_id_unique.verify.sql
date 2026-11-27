-- Run BEFORE applying: must return 0 rows.
select razorpay_payment_id, count(*) from public.orders where razorpay_payment_id is not null group by 1 having count(*) > 1;
-- After applying: expect 1 row.
select indexname from pg_indexes where indexname = 'orders_razorpay_payment_id_key';
