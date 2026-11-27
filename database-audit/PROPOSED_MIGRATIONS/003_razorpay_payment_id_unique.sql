-- 003 · P2 · One Razorpay payment can only ever be applied to one order.
-- Data impact: none (0 duplicates today; check with the verify script first). App impact: none.
-- Run on its own (CONCURRENTLY).
create unique index concurrently if not exists orders_razorpay_payment_id_key
  on public.orders (razorpay_payment_id) where razorpay_payment_id is not null;
