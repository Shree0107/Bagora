# Relationships & ERD: Bagora

## Entity-relationship diagram (current)

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "id (CASCADE)"
  AUTH_USERS ||--o{ CART_ITEMS : "user_id (CASCADE)"
  AUTH_USERS ||--o{ ORDERS : "user_id (SET NULL)"
  AUTH_USERS ||--o{ REVIEWS : "user_id (CASCADE)"
  CATEGORIES ||--o{ PRODUCTS : "category_id (RESTRICT)"
  PRODUCTS ||--o{ PRODUCT_VARIANTS : "product_id (CASCADE)"
  PRODUCTS ||--o{ PRODUCT_IMAGES : "product_id (CASCADE)"
  PRODUCT_VARIANTS |o--o{ PRODUCT_IMAGES : "variant_id (SET NULL)"
  PRODUCTS ||--o{ CART_ITEMS : "product_id (CASCADE)"
  PRODUCT_VARIANTS ||--o{ CART_ITEMS : "variant_id (CASCADE)"
  ORDERS ||--o{ ORDER_ITEMS : "order_id (CASCADE)"
  PRODUCTS |o--o{ ORDER_ITEMS : "product_id (SET NULL)"
  PRODUCT_VARIANTS |o--o{ ORDER_ITEMS : "variant_id (SET NULL)"
  PRODUCTS ||--o{ REVIEWS : "product_id (CASCADE)"
```

Standalone tables, with no foreign keys: `newsletter_subscribers`, `contact_messages` (`order_ref` is free text) and `rate_limits`.

## Foreign keys and delete behaviour

| FK | On delete | Assessment |
|---|---|---|
| profiles.id → auth.users | CASCADE | ✅ Deleting a user removes the profile |
| cart_items.user_id → auth.users | CASCADE | ✅ |
| cart_items.product_id → products | CASCADE | ✅ |
| cart_items.variant_id → product_variants | CASCADE | ✅ |
| orders.user_id → auth.users | SET NULL | ✅ Order history survives account deletion |
| order_items.order_id → orders | CASCADE | ⚠ Acceptable: only the server can delete orders. Deleting an order erases its lines, so prefer **cancelling** orders over deleting them. |
| order_items.product_id → products | SET NULL | ✅ The snapshot (name, slug, price, colour) keeps the history |
| order_items.variant_id → product_variants | SET NULL | ✅ Same |
| products.category_id → categories | RESTRICT | ✅ You can't delete a shelf that still holds bags |
| product_variants.product_id → products | CASCADE | ✅ |
| product_images.product_id → products | CASCADE | ✅ Storage files are removed by the admin action |
| product_images.variant_id → product_variants | SET NULL | ✅ The photo falls back to "all colours" |
| reviews.product_id → products | CASCADE | ⚠ Deleting a product erases its reviews. Fine for a small shop; deactivate products instead (`is_active=false`). |
| reviews.user_id → auth.users | CASCADE | ✅ Right-to-erasure friendly |

## Relationships not enforced by the database
1. **`cart_items.variant_id` belongs to `cart_items.product_id`.** Nothing enforces this; the app keeps it consistent today (0 mismatches). Proposed: composite FK (migration 008).
2. **`product_images.variant_id` belongs to the same product.** Not enforced; 0 mismatches today. The same composite-key technique can cover it.
3. **`order_items` product/variant consistency.** Not enforced, and that's intentional: both are snapshots that may become NULL.
4. **`contact_messages.order_ref` → orders.** Free text by design (customers type it).

## Ownership rules (who can create what)
- A customer **cannot create orders at all**. There's no INSERT policy or grant path; orders are created only by `/api/checkout` with the service role, which sets `user_id` from the verified session. So a customer can't create an order that belongs to someone else.
- Order lines are created only by the server, in the same request.
- Reviews: `user_id = auth.uid()`, and the reviewer must have bought the bag (`has_purchased`).
- Cart rows: `user_id = auth.uid()` on insert and update.
