# Database inventory: Bagora (Supabase project `xipaxswvcfdyrmguwqtw`)

Snapshot taken **2026-11-27**, read-only (catalog queries + Supabase advisors). Postgres 17.11, region eu-west-1.
No credentials or customer data are recorded here.

## Schemas in use
- `public`: application tables (12), functions (14), enums (4).
- `auth`: Supabase Auth (`auth.users`) plus one app trigger, `on_auth_user_created`.
- `storage`: bucket `product-images` and 4 policies.

## Extensions
`plpgsql 1.0`, `pg_stat_statements 1.11`, `uuid-ossp 1.1`, `pgcrypto 1.3`, `supabase_vault 0.3.2`.
`uuid-ossp` is unused: the app uses `gen_random_uuid()`, which is built in.

## Enums
| Enum | Values |
|---|---|
| `user_role` | customer, admin |
| `order_status` | pending, confirmed, paid, shipped, delivered, cancelled |
| `payment_status` | pending, paid, failed, cancelled, refunded |
| `market` | in (single value since `08_remove_france.sql`) |

## Sequences / views / materialized views
None. All primary keys are UUIDs; `rate_limits` uses a text key.

## Migration history
- `supabase_migrations` is **empty**.
- The schema was built by running `supabase/01…09_*.sql` by hand in the SQL Editor, so nothing records which files have been applied.
- Evidence that all nine ran:
  - `restock_on_cancel` exists, so 09 ran.
  - `market` holds only `'in'`, so 08 ran.
  - `product_variants` exists, so 07 ran.

## Tables (row counts at snapshot)
| Table | Rows | Cols | RLS | Purpose |
|---|---|---|---|---|
| `profiles` | 2 | 6 | on | One row per auth user; `role` = customer/admin |
| `categories` | 4 | 7 | on | Shelves: Totes, Crossbody, Shoulder, Work Bags |
| `products` | 7 | 21 | on | Bag: name, slug, INR price, details, denormalised `stock` |
| `product_variants` | 7 | 11 | on | Colour of a bag; **stock lives here** |
| `product_images` | 9 | 7 | on | Photos; optional `variant_id` |
| `cart_items` | 1 | 7 | on | Saved cart of signed-in users |
| `orders` | 3 | 24 | on | Order header: amounts, address snapshot (jsonb), payment fields |
| `order_items` | 5 | 11 | on | Line snapshot (name, price, colour at purchase time) |
| `reviews` | 0 | 9 | on | Verified-buyer reviews |
| `newsletter_subscribers` | 0 | 4 | on | Email sign-ups |
| `contact_messages` | 0 | 8 | on | Contact form |
| `rate_limits` | 1 | 3 | on (no policies) | Server-only fixed-window limiter |

## Columns
Types: `uuid`, `text`, `integer`, `bigint`, `numeric`, `smallint`, `boolean`, `timestamptz`, `jsonb`, `text[]`, and the enums above.
`*_cents` columns hold **paise** (₹1 = 100).

### profiles
| Column | Type | Null | Default |
|---|---|---|---|
| id (PK, FK→auth.users CASCADE) | uuid | not null | |
| email | text | not null | |
| full_name | text | null | |
| role | user_role | not null | 'customer' |
| created_at / updated_at | timestamptz | not null | now() |

### categories
| Column | Type | Null | Default |
|---|---|---|---|
| id (PK) | uuid | not null | gen_random_uuid() |
| name | text | not null | |
| slug (UNIQUE, CHECK kebab-case) | text | not null | |
| description | text | not null | '' |
| image_url | text | null | |
| sort_order | integer | not null | 0 |
| created_at | timestamptz | not null | now() |

### products
| Column | Type | Null | Default / constraint |
|---|---|---|---|
| id (PK) | uuid | not null | gen_random_uuid() |
| category_id (FK→categories RESTRICT) | uuid | not null | |
| name | text | not null | |
| slug (UNIQUE, CHECK kebab-case) | text | not null | |
| description | text | not null | '' |
| price_inr_paise | **bigint** | null | ⚠ no `>= 0` check (drift) |
| stock | integer | not null | 0, CHECK ≥ 0, kept = Σ active variant stock by trigger |
| is_active / is_featured | boolean | not null | true / false |
| style_ref | text | null | |
| width_cm, height_cm, depth_cm, strap_drop_cm | numeric(5,1) | null | CHECK > 0 |
| weight_g | integer | null | CHECK > 0 |
| fits | text[] | not null | '{}' |
| leather, hardware, lining | text | null | |
| created_at / updated_at | timestamptz | not null | now() |

### product_variants
| Column | Type | Null | Default / constraint |
|---|---|---|---|
| id (PK) | uuid | not null | |
| product_id (FK→products CASCADE) | uuid | not null | UNIQUE(product_id, colour_name) |
| colour_name | text | not null | CHECK length 1–40 |
| colour_hex | text | not null | '#3B2A20', CHECK `^#[0-9A-Fa-f]{6}$` |
| colour_family | text | not null | 'brown', CHECK in 10 families |
| sku | text | null | UNIQUE (all 7 rows currently NULL) |
| stock | integer | not null | 0, CHECK ≥ 0 |
| sort_order | integer | not null | 0 |
| is_active | boolean | not null | true |
| created_at / updated_at | timestamptz | not null | now() |

### product_images
- `id` PK
- `product_id`: FK → products, CASCADE
- `variant_id`: FK → product_variants, SET NULL; nullable (NULL means "all colours")
- `url` text not null
- `alt` text, default ''
- `sort_order` int, default 0
- `created_at`

### cart_items
- `id` PK
- `user_id`: FK → auth.users, CASCADE
- `product_id`: FK → products, CASCADE
- `variant_id`: FK → product_variants, CASCADE; not null
- `quantity`: CHECK 1–99
- `created_at`, `updated_at`
- UNIQUE(user_id, variant_id)

### orders
| Column | Type | Notes |
|---|---|---|
| id (PK) | uuid | |
| user_id | uuid | FK→auth.users **SET NULL** (keeps history) |
| email | text not null | |
| status | order_status | default pending |
| subtotal_cents, shipping_cents, discount_cents, tax_cents, total_cents | integer | all ≥ 0; CHECK total = subtotal + shipping − discount |
| currency | text | 'inr'; CHECK market='in' AND currency='inr' |
| market | market | 'in' (single value) |
| language | text | 'en'; CHECK = 'en' |
| payment_provider | text | CHECK null/razorpay/cod |
| payment_status | payment_status | default pending |
| payment_method | text | |
| prices_include_tax | boolean | true |
| shipping_method | text | |
| shipping_address | jsonb | snapshot {name, phone, address{…}} |
| razorpay_order_id | text | UNIQUE |
| razorpay_payment_id | text | **not unique** |
| checkout_key | uuid | partial UNIQUE (user_id, checkout_key) |
| paid_at | timestamptz | |
| created_at / updated_at | timestamptz | |

### order_items
- `id` PK
- `order_id`: FK → orders, CASCADE
- `product_id`: FK → products, SET NULL
- `variant_id`: FK → product_variants, SET NULL
- `product_name` (not null), `product_slug`, `colour_name`, `image_url`
- `unit_price_cents`: CHECK ≥ 0
- `quantity`: CHECK > 0
- `created_at`

### reviews
- `id` PK
- `product_id`: FK → products, CASCADE
- `user_id`: FK → auth.users, CASCADE
- `author_name`: 1–60 characters
- `rating` smallint: 1–5
- `title`: ≤ 120 characters
- `body`: 10–2000 characters
- `status`: published or hidden
- `created_at`
- UNIQUE(product_id, user_id)

### newsletter_subscribers
- `id` PK
- `email`: CHECK format and ≤ 254 characters; UNIQUE index on lower(email)
- `source`: default 'footer'
- `created_at`

### contact_messages
- `id` PK
- `name`: 1–80 characters
- `email`: ≤ 254 characters, **no format check**
- `phone`: ≤ 20 characters
- `order_ref`: ≤ 40 characters
- `message`: 5–4000 characters
- `handled` boolean, default false
- `created_at`

### rate_limits
`key` (text) PK, `window_start` timestamptz, `hits` int.

## Indexes (37)
| Table | Indexes |
|---|---|
| cart_items | pkey · `cart_items_user_variant_key` UNIQUE(user_id, variant_id) · `cart_items_user_idx`(user_id) · `cart_items_product_idx` · `cart_items_variant_idx` |
| categories | pkey · `categories_slug_key` |
| contact_messages | pkey |
| newsletter_subscribers | pkey · `newsletter_email_idx` UNIQUE(lower(email)) |
| order_items | pkey · `order_items_order_idx` · `order_items_product_idx` · `order_items_variant_idx` |
| orders | pkey · `orders_razorpay_order_id_key` · `orders_user_checkout_key_idx` (partial unique) · `orders_user_created_idx`(user_id, created_at desc) · `orders_status_idx` · `orders_market_created_idx`(market, created_at desc) |
| product_images | pkey · `product_images_product_idx`(product_id, sort_order) · `product_images_variant_idx` |
| product_variants | pkey · UNIQUE(product_id, colour_name) · `product_variants_sku_key` · `product_variants_product_idx`(product_id, sort_order) · `product_variants_family_idx`(colour_family) WHERE is_active |
| products | pkey · `products_slug_key` · `products_category_active_idx` · `products_created_at_idx` · `products_featured_idx` WHERE is_featured |
| profiles | pkey |
| rate_limits | pkey |
| reviews | pkey · UNIQUE(product_id, user_id) · `reviews_product_idx`(product_id, created_at desc) WHERE published |

## Functions (public)
| Function | Security | search_path | EXECUTE granted to |
|---|---|---|---|
| `is_admin()` | DEFINER | '' | PUBLIC (needed by RLS) |
| `has_purchased(uuid)` | DEFINER | '' | PUBLIC |
| `handle_new_user()` (trigger) | DEFINER | '' | PUBLIC ⚠ |
| `sync_product_stock()` (trigger) | DEFINER | '' | PUBLIC ⚠ |
| `restock_on_cancel()` (trigger) | DEFINER | '' | PUBLIC ⚠ |
| `protect_order_fields()`, `protect_profile_role()`, `set_updated_at()`, `cod_cancel_payment_status()` (triggers) | INVOKER | '' | PUBLIC |
| `apply_order_stock(uuid, bool)` | DEFINER | '' | service_role |
| `confirm_order_payment(…)` | DEFINER | '' | service_role |
| `place_cod_order(uuid)` | DEFINER | '' | service_role |
| `mark_cod_collected(uuid)` | DEFINER | '' | service_role |
| `hit_rate_limit(text,int,int)` | DEFINER | '' | service_role |

Every function pins `search_path = ''`.

## Triggers
| Table | Trigger | Timing | Function |
|---|---|---|---|
| auth.users | on_auth_user_created | AFTER INSERT | handle_new_user |
| profiles | protect_profile_role / set_updated_at | BEFORE UPDATE | |
| products | set_updated_at | BEFORE UPDATE | |
| product_variants | set_updated_at / sync_product_stock | BEFORE / AFTER | |
| cart_items | set_updated_at | BEFORE UPDATE | |
| orders | protect_order_fields, cod_cancel_payment_status, set_updated_at | BEFORE UPDATE | |
| orders | restock_on_cancel | AFTER UPDATE OF status | |

## RLS policies
See [DATABASE_SECURITY_REPORT.md](DATABASE_SECURITY_REPORT.md) for the full matrix (32 public policies + 4 storage).

## Grants
- `anon` and `authenticated` hold **SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES and TRIGGER** on all 12 tables. This is the Supabase default. RLS limits rows, but TRUNCATE is not covered by RLS.
- Exception: `authenticated` has only column-level `UPDATE(status)` on `orders`.

## Storage
- Bucket `product-images`: public read by URL, 5 MB limit, MIME jpeg/png/webp/avif.
- Policies: SELECT, INSERT, UPDATE and DELETE are admin-only.

## Repo ↔ database drift
| Item | Migration files | Live database |
|---|---|---|
| `products.price_inr_paise` type | `integer` (05) | **bigint** |
| `CHECK (price_inr_paise is null or >= 0)` | declared in 05 | **missing** |
| Migration tracking | 01–09 files | `supabase_migrations` empty |

Everything else matches 01–09 after the intended drops in 07 and 08.
