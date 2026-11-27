# Database audit report: Bagora (VÉRANE)

- **Scope:** Supabase project `xipaxswvcfdyrmguwqtw` (Postgres 17.11) compared against the repo's `supabase/01…09_*.sql`.
- **Method:** read-only catalog queries, Supabase security and performance advisors, and integrity counts. No data or schema was changed.
- **Date:** 2026-11-27.

Companion documents:
- [Inventory](DATABASE_INVENTORY.md)
- [Relationships / ERD](DATABASE_RELATIONSHIPS.md)
- [Security / RLS](DATABASE_SECURITY_REPORT.md)
- [Performance](DATABASE_PERFORMANCE_REPORT.md)
- [Cleanup plan](DATABASE_CLEANUP_PLAN.md)

## Executive summary
- The database is **well structured for a startup store**: 12 tables, normalised where it matters, snapshots where history matters, RLS on every table, server-only payment and stock logic, and all functions hardened with `search_path=''`.
- The live data is clean: there are no orphans, total mismatches, negative values or duplicate payments, and stock is in sync.
- **No P0 issues.** Four P1 items:
  - a missing price check (drift from the repo);
  - an **oversell race** in COD stock reservation;
  - leaked-password protection is off;
  - there is no migration tracking.
- Every fix is additive and reversible.

## Answers to your questions

| # | Question | Answer |
|---|---|---|
| 1 | Is the database properly structured? | **Yes.** Clear entities, UUID keys, `timestamptz` everywhere, integer paise for money, enums and CHECKs for statuses, FK coverage, historical snapshots on orders. Two drifts from the repo (price type and check). |
| 2 | Are all tables necessary and clearly organised? | **Yes.** All 12 are used by the app (`rate_limits` by the server). No duplicate tables. |
| 3 | Are all columns correctly defined? | **Mostly.** Issues: the missing price ≥ 0 check; `price_inr_paise` is `bigint` while order amounts are `integer` (harmless); `*_cents` names hold paise; `market` and `language` are now single-value. |
| 4 | Are relationships and constraints correct? | **Yes.** Delete rules protect history (orders → SET NULL on user, items → SET NULL on product). Gaps: the cart colour ↔ bag link isn't enforced, and `razorpay_payment_id` isn't unique. |
| 5 | Are RLS policies secure? | **Yes.** Customers only see their own data and can't touch prices, stock, payment status or roles. Hardening: function EXECUTE grants, TRUNCATE grants, the review-update check, leaked-password protection. |
| 6 | Are indexes sufficient? | **For now, yes.** Add `reviews(user_id)`; add admin list indexes as you grow. One duplicate index. |
| 7 | Are there duplicate or redundant structures? | Minor: `cart_items_user_idx` (duplicate), `orders_market_created_idx` (low value), single-value `market`/`language` columns, and `products.stock` (intentional denormalisation). |
| 8 | Can it support growth? | **Yes**, to tens of thousands of orders, with the P1/P2 fixes, backups (Pro plan) and migration tracking. Later additions: payments/refunds, shipments/tracking and an audit log, when those features are built. |
| 9 | What should be improved? | See the prioritised list below. |
| 10 | Can these be done without losing data? | **Yes.** All proposals add constraints, indexes, comments or locks, or revoke unneeded privileges. None drops or rewrites data. Each has a rollback. |

## Table-by-table analysis

| Table | Purpose | Good practice | Security | Performance | Gaps | Used by app |
|---|---|---|---|---|---|---|
| profiles | user + role | ✅ PK=auth id, role enum, trigger-created | ✅ own/admin; role locked by trigger | ✅ | `email` editable by user (cosmetic) | auth, admin |
| categories | shelves | ✅ slug check + unique | ✅ public read, admin write | ✅ tiny | no `updated_at` (P3) | shop, header, admin |
| products | bags | ✅ checks on sizes, slug | ✅ active-only for public | ✅ | **price ≥ 0 check missing (D1)**; `stock` derived | everywhere |
| product_variants | colour + stock | ✅ hex/family/name checks, unique per product | ✅ admin write | ✅ | SKUs empty (data) | shop, cart, checkout |
| product_images | photos | ✅ | ✅ | ✅ | variant↔product not enforced (0 issues) | gallery, admin |
| cart_items | saved cart | ✅ unique (user, variant), qty 1–99 | ✅ own only | duplicate user index | variant↔product not enforced (D4) | cart |
| orders | order header | ✅ amount checks, total formula, idempotency key, unique Razorpay order | ✅ read own; status-only admin update; field lock trigger | ✅ | payment id not unique (D3); single-value columns | checkout, account, admin, webhooks |
| order_items | line snapshot | ✅ snapshot of name/price/colour | ✅ via parent order | ✅ | — | orders, invoice |
| reviews | verified reviews | ✅ rating/body checks, one per user per product | ✅ verified-buyer insert | missing user_id index (I1) | update check (S4) | product page, admin |
| newsletter_subscribers | sign-ups | ✅ format check, case-insensitive unique | ✅ server insert, admin read | ✅ | — | footer/home, admin |
| contact_messages | contact form | ✅ length checks | ✅ server insert, admin | inbox index (P3) | no email format check (P3) | contact, admin |
| rate_limits | anti-abuse | ✅ | ✅ server only | never purged (C5) | — | server |

## Normalisation (1NF–3NF)
- **1NF:** satisfied. `products.fits text[]` is a small, fixed tag list (acceptable; a lookup table would be over-normalisation). `orders.shipping_address jsonb` is an intentional **snapshot** for invoices, not live data.
- **2NF/3NF:** satisfied. Product attributes depend only on the product, variant attributes only on the variant.
- **Intentional denormalisation:**
  - `products.stock` is the sum of its variants, kept by a trigger, and verified in sync.
  - `order_items.product_name`, `unit_price_cents` and `colour_name` are historical truth.
  - `orders.email` keeps the order contact even if the account is deleted.
- **No over-normalisation:** no needless join tables.

## E-commerce integrity checks (live data)
| Check | Result |
|---|---|
| Negative prices or stock | 0 |
| Active products without a price or variant | 0 |
| Product stock ≠ Σ variant stock | 0 |
| Orders with subtotal ≠ Σ lines, or total ≠ formula | 0 |
| Orders without lines | 0 |
| Duplicate Razorpay payments | 0 |
| Cart or image colour from another bag | 0 |
| Auth users without a profile | 0 |
| Abandoned online checkouts > 24 h | 1 (took no stock) |
| Order lines without a variant (pre-variant order) | 1 (handled by the fallback logic) |

Business rules enforced in the database:
- Totals are computed on the server and re-checked against Razorpay.
- Confirmed or paid orders can't change amounts or address (trigger).
- An online order can't ship unpaid; a COD order must be confirmed before shipping.
- Webhooks are idempotent.
- Cancelling restocks automatically (09).
- **Gap: the concurrent oversell race (D2), fixed by migration 006.**

## Naming conventions
- ✅ snake_case everywhere, plural table names, `id` PKs, `<table>_id` FKs, `created_at`/`updated_at`, `is_*` booleans, `*_key`/`*_idx`/`*_check` constraint and index names (mostly Postgres defaults).
- ⚠ `*_cents` holds paise. Documented by migration 010; renaming isn't worth the app churn.
- ⚠ `colour_*` (British) vs `color` elsewhere. Consistent within the schema, so leave it.
- ⚠ `newsletter_email_idx` is a unique index without `_key`. Cosmetic.

## Architecture

**Current:**
```
                         ┌──────────────┐
  auth.users ──1:1──► profiles (role)  │  storage: product-images (public read, admin write)
     │  │  └──1:n──► reviews ◄──n:1── products ◄──n:1── categories
     │  └─────1:n──► cart_items ──n:1──► product_variants ◄──n:1── products
     │                                   ▲          ▲
     └─(SET NULL)1:n► orders ──1:n──► order_items (snapshot; product/variant SET NULL)
  standalone: newsletter_subscribers · contact_messages · rate_limits (server only)
  server-only functions: place_cod_order · confirm_order_payment · mark_cod_collected · apply_order_stock · hit_rate_limit
```

**Proposed (no new tables now; additions marked +):**
```
  same entities
  + products.price_inr_paise CHECK ≥ 0            + orders.razorpay_payment_id UNIQUE
  + apply_order_stock locks variant rows           + reviews(user_id) index, admin list indexes
  + cart_items (variant_id, product_id) → product_variants (id, product_id)
  + purge_rate_limits()                            + column comments
  − API roles lose TRUNCATE/REFERENCES/TRIGGER and EXECUTE on trigger functions
  Future, when the features are built: payments/refunds · shipments (courier, AWB) · admin audit_log
```

## Prioritised improvements
1. **P1:** `001` price check · `006` stock row locks · enable leaked-password protection · start migration tracking (Supabase CLI baseline).
2. **P2:**
   - `004` function grants, `005` table grants, `007` review policy;
   - `002` reviews index, `003` unique payment id, `009` rate-limit purge;
   - Supabase Pro for backups.
3. **P3:** `008` cart FK · `010` comments · `011` admin indexes · removal candidates R1–R3 (with approval) · fill SKUs · cancel stale pending orders.

**Awaiting your approval.** Tell me which items to apply, for example "apply P1 and P2". I'll then run each on a staging branch first, verify it, and only then apply it to Bagora.
