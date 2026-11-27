# Cleanup plan: Bagora database

**Nothing here has been executed.**
- Each item has a proposed migration (`PROPOSED_MIGRATIONS/`), a rollback (`ROLLBACK_SCRIPTS/`) and a check (`VERIFICATION_SCRIPTS/`).
- Every proposal is additive or a privilege change. **No table, column or row is deleted.** Removal candidates are listed separately and need your explicit approval.

## How to apply (when approved)
1. **Back up first.** Use Dashboard → Database → Backups (Pro), or `pg_dump`.
2. **Test on staging.** Create a Supabase **branch** or a second free project, run `supabase/01…09`, then the proposed migration, then its verify script.
3. **Production.** Run in the SQL Editor in the order below. Statements marked CONCURRENTLY must be run **on their own** (not in a transaction).
4. **Verify.** Run `VERIFICATION_SCRIPTS/000_full_health_check.sql` before and after; every `bad_*` row should be 0.
5. **Record it.** Copy each applied file into `supabase/` as `10_…`, `11_…` so the repo matches the live database (see M1).

## P0: critical
None. No data-integrity or security failure was found in live data or RLS.

## P1: important

| # | Problem | Data / app affected? | Fix | Rollback | Lock / downtime |
|---|---|---|---|---|---|
| **D1** ✅ APPLIED 2026-11-27 (`supabase/10_…`) | `products.price_inr_paise` has **no `>= 0` check** in the live DB (05 declared it; drift) | No / No | `001_products_price_check.sql` | drop constraint | instant (7 rows) |
| **D2** ✅ APPLIED 2026-11-27 (`supabase/11_…`) | **Oversell race**: `apply_order_stock` checks stock without locking variant rows, so two simultaneous COD orders for the last piece both succeed and stock silently floors at 0 | No / No (same function signature) | `006_apply_order_stock_row_locks.sql` | restores the captured live body | row locks during one checkout |
| **S1** ⏳ owner to enable (Pro plan) | Leaked-password protection is off | No / No | Dashboard: Auth → Email → *Prevent use of leaked passwords* | toggle off | none |
| **M1** ✅ started 2026-11-27 (Supabase migration history; CLI baseline optional, see SETUP.md 4b) | No migration tracking: `supabase_migrations` is empty and files are run by hand | No / No | Adopt the Supabase CLI: `supabase link`, `supabase db pull` to baseline, then put future changes in `supabase/migrations/` | n/a | none |

## P2: maintainability, security hardening, performance

| # | Problem | Fix |
|---|---|---|
| S2 | Trigger-only SECURITY DEFINER functions are callable via `/rpc` (advisor) | `004_revoke_trigger_function_execute.sql` |
| S3 | API roles hold TRUNCATE, REFERENCES and TRIGGER (TRUNCATE ignores RLS) | `005_revoke_unneeded_table_privileges.sql` |
| S4 | A review could be moved to a product the user didn't buy | `007_reviews_update_policy.sql` (policy replacement; current definition saved in rollback) |
| I1 | `reviews.user_id` has no index (advisor) | `002_reviews_user_id_index.sql` |
| D3 | `razorpay_payment_id` is not unique | `003_razorpay_payment_id_unique.sql` |
| C5 | `rate_limits` is never purged | `009_rate_limits_purge.sql` (+ optional pg_cron) |
| B1 | Supabase **free plan has no daily backups or PITR** | Upgrade to Pro before launch, or a scheduled `pg_dump` |

## P3: optional

| # | Item | Fix |
|---|---|---|
| D4 | A cart line's colour isn't forced to belong to its bag | `008_cart_variant_belongs_to_product.sql` |
| N1 | `*_cents` columns actually hold paise; `products.stock` is derived | `010_document_columns.sql` (comments only, no renames) |
| I2–I4 | Admin list indexes for growth | `011_admin_list_indexes.sql` |
| D5 | All 7 variants have no SKU | Fill SKUs in Admin (data entry, not SQL) |
| D6 | 1 online order pending > 24 h (abandoned checkout; took no stock) | App-side scheduled job to cancel stale pending orders (`cancelUnpaidOrder` exists, not scheduled) |
| C6 | Two permissive SELECT policies on `product_variants` (advisor) | Split `variants_admin_write` into INSERT, UPDATE and DELETE. Optional. |
| X1 | Extension `uuid-ossp` unused | Leave it; harmless |
| R0 | Region eu-west-1, customers in India (latency) | Only relevant if you ever move the project, to ap-south-1 |

## Removal candidates: report only, need your approval
| # | Object | Why it's a candidate | Risk if removed | Recommendation |
|---|---|---|---|---|
| R1 | index `cart_items_user_idx` | Duplicate: the leading column of UNIQUE `(user_id, variant_id)` | None | Approve to drop |
| R2 | index `orders_market_created_idx` | `market` has a single value | None once `orders_created_idx` (011) exists | Approve after 011 |
| R3 | index `orders_status_idx` | Superseded by `orders_status_created_idx` | None once 011 exists | Approve after 011 |
| R4 | columns `orders.market`, `orders.language` and enum `market` | Single-value since 08 | The app writes them on every order and the types reference them | **Keep** (documented in 010) |
| R5 | column `products.stock` | Derived from variants (denormalised) | Shop filters and the admin use it | **Keep**: the trigger keeps it correct |
| R6 | table `rate_limits` | Not referenced by the frontend | Used by `src/lib/rate-limit.ts` (server) | **Keep** |

## Not recommended (and why)
- **NUMERIC for money:** integer minor units (paise) is the safer, standard choice: no rounding drift, and Razorpay uses paise too. Keep it.
- **Renaming columns or tables:** a cosmetic gain that would break the app. Document instead (010).
- **A separate `payments` table:** one payment per order today. Add it only when you support partial refunds or multiple attempts per order.
- **An `addresses` table:** orders keep an address snapshot (correct for invoices). Add saved addresses only if you build an "address book" feature.
