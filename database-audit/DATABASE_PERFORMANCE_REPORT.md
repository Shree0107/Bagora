# Performance & indexing report: Bagora

The data is tiny (7 products, 3 orders, under 1 MB in total), so every query is fast today. These recommendations are about **growth** to thousands of orders. Advisor "unused index" warnings mean little at this volume.

## Missing indexes
| # | Pri | Index | Why |
|---|---|---|---|
| I1 | P2 | `reviews (user_id)` | Advisor: unindexed FK. Deleting a user cascades to reviews, and the `has_purchased`/review policies filter by user. |
| I2 | P3 | `orders (created_at desc)` | Admin order list sorts every order by date; today it scans the table |
| I3 | P3 | `orders (status, created_at desc)` | Admin filters "Paid · to ship" or "COD · to ship" by status and sorts by date; replaces `orders_status_idx` |
| I4 | P3 | `contact_messages (handled, created_at desc)` | Admin messages list |
| I5 | P3 | `rate_limits (window_start)` | Needed if stale rows are purged (see C5) |

## Duplicate or low-value indexes (removal candidates, **not** dropped)
| Index | Reason | Recommendation |
|---|---|---|
| `cart_items_user_idx (user_id)` | Fully covered by the leading column of UNIQUE `(user_id, variant_id)` | Candidate: drop after approval (saves write cost) |
| `orders_market_created_idx (market, created_at)` | `market` now has one value (`'in'`) | Candidate: replace with I2 |
| `orders_status_idx (status)` | Superseded by I3 if added | Keep until I3 exists |
| `products_featured_idx`, `product_images_variant_idx`, `cart_items_variant_idx`, `order_items_*_idx` | Advisor "unused", but they back FKs and cascades or the home page | **Keep** |

## Queries reviewed (from the app)
| Query | Index used / adequate |
|---|---|
| Shop listing: `products where is_active and price not null [and category_id] order by is_featured, created_at` | `products_category_active_idx`, `products_created_at_idx` ✅ (fine up to thousands of products) |
| Product page by slug | `products_slug_key` ✅ |
| Variants and images per product (embedded) | `(product_id, sort_order)` indexes ✅ |
| Colour filter (`colour_family`) | Partial index exists; the app filters in memory today (fine at this size) |
| Account orders `where user_id order by created_at desc` | `orders_user_created_idx` ✅ |
| Track order: id range + email | PK range scan ✅ |
| Order items by order | `order_items_order_idx` ✅ |
| Reviews per product | partial `reviews_product_idx` ✅ |
| Newsletter dedup | `newsletter_email_idx` (lower(email)) ✅ |

## Other performance and maintainability items
| # | Pri | Item | Proposal |
|---|---|---|---|
| C5 | P2 | `rate_limits` is never purged; it grows by one row per visitor IP per form | Migration **009**: `purge_rate_limits()` (service_role only), run daily (pg_cron or a Vercel cron) |
| C6 | P3 | Advisor "multiple permissive policies" on `product_variants` SELECT for authenticated (`variants_admin_write` FOR ALL + the select policy) | Optional: split `variants_admin_write` into INSERT, UPDATE and DELETE policies. Minor CPU saving. |
| C7 | P3 | Product search will need text search | When search is added: a `tsvector` generated column + GIN index |
| C8 | info | Region **eu-west-1** while customers are in India | Latency from India to Ireland is about 150–200 ms per query. If you ever rebuild the project, choose **ap-south-1 (Mumbai)**. A migration is a project move, not a schema change. |
