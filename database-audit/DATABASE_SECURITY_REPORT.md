# Security & RLS report: Bagora

**Verdict:** RLS design is **sound**. No customer can read another customer's data, change prices, payment status or stock, or make themselves admin. The findings below are hardening, not open holes.

## RLS matrix (public schema)

`own` means `user_id = auth.uid()`; `admin` means `is_admin()`; — means no policy (denied).

| Table | anon SELECT | auth SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|---|
| profiles | — | own or admin | — (trigger creates it) | own row; **role change blocked by trigger** | — |
| categories | all | all | admin | admin | admin |
| products | active | active or admin | admin | admin | admin |
| product_variants | active variant of an active product | same, or admin | admin | admin | admin |
| product_images | when the product is active | same, or admin | admin | admin | admin |
| cart_items | — | own | own | own | own |
| orders | — | own or admin | — (server only) | admin, **column `status` only** (grant) + trigger rules | — |
| order_items | — | via own order, or admin | — | — | — |
| reviews | published | published, own or admin | own **and has_purchased** | own (stays published) or admin | own or admin |
| newsletter_subscribers | — | admin | — (server only) | — | admin |
| contact_messages | — | admin | — (server only) | admin | admin |
| rate_limits | — | — | — | — | — (server only, intended) |
| storage `product-images` | public URL read | admin list | admin | admin | admin |

## Business rules verified

| Rule | How it's enforced | Status |
|---|---|---|
| Customers see only their own orders | `orders_select_own_or_admin`; `order_items` checked through the parent order | ✅ |
| Customers can't create or alter orders | No INSERT policy. UPDATE needs admin, and authenticated users hold only `UPDATE(status)` | ✅ |
| Customers can't change prices or stock | Writes to products and variants are admin-only | ✅ |
| Payment status can't be forged | Only `confirm_order_payment` (service_role) sets it after the server verifies with Razorpay; `protect_order_fields` locks amounts once confirmed | ✅ |
| Customers can't become admin | `protect_profile_role` trigger | ✅ |
| Duplicate webhooks are safe | `confirm_order_payment` locks the row and returns false if already paid | ✅ |
| SECURITY DEFINER functions are safe | All pin `search_path=''`; payment and stock functions are service_role only | ✅ |
| Service key stays out of the browser | `SUPABASE_SECRET_KEY` is only read in `src/lib/supabase/admin.ts` (server-only); not `NEXT_PUBLIC_` | ✅ |

## Findings

| # | Pri | Finding | Risk | Proposal |
|---|---|---|---|---|
| S1 | **P1** | **Leaked-password protection is off** (Supabase Auth advisor) | Customers can use passwords already exposed in breaches | Dashboard: **Authentication → Sign In / Providers → Email → Prevent use of leaked passwords**. No SQL. |
| S2 | P2 | Trigger functions `handle_new_user`, `sync_product_stock` and `restock_on_cancel` are SECURITY DEFINER with EXECUTE for PUBLIC, so they're exposed at `/rest/v1/rpc/*` (advisor WARN) | Calling a trigger function directly fails, so there's no exploit, but they shouldn't be exposed | Migration **004**: revoke EXECUTE from PUBLIC, anon and authenticated on trigger-only functions; revoke `has_purchased` from anon. **Keep `is_admin` callable**, because the anon SELECT policies use it. |
| S3 | P2 | `anon` and `authenticated` hold TRUNCATE, REFERENCES and TRIGGER on every table (Supabase default) | TRUNCATE bypasses RLS. It isn't reachable through the REST API, but it's unnecessary privilege. | Migration **005**: revoke TRUNCATE, REFERENCES and TRIGGER only. No app impact. |
| S4 | P2 | `reviews_update_own_or_admin` WITH CHECK doesn't re-check `has_purchased`, so a buyer could move their review to a product they didn't buy | Review integrity | Migration **007**: add `has_purchased(product_id)` to the WITH CHECK |
| S5 | P3 | `profiles_update_own` lets a user edit `profiles.email` (it doesn't change the login email) | Cosmetic mismatch with `auth.users` | Optional: column-level grant `UPDATE(full_name)` only. Check `src/lib/auth-actions.ts` first. |
| S6 | P3 | `cart_items` allows a variant from a different product | Data integrity, not security | Migration **008** (composite FK) |
| S7 | info | `rate_limits` has RLS on and no policies (advisor INFO) | Intended: server-only table | None |
| S8 | info | Bucket `product-images` is public | Intended for product photos; don't store private files there | None |

## Customer data minimisation
- Personal data held: `profiles.email` and `full_name`; `orders.email`, plus `shipping_address` (name, phone, address); and contact messages.
- No card or UPI data is stored; Razorpay holds it.
- Account deletion: `orders.user_id` becomes NULL but the address snapshot is kept. That's needed for GST records, so state it in the privacy policy (DPDP Act 2023).
