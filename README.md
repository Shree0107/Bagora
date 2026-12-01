# YALUNE

**The quiet beauty of individuality.** An online store for genuine leather handbags imagined in Paris and crafted in India: totes, crossbody, shoulder and work bags, priced in ₹ with GST included.

Built with **Next.js 16** (App Router) · **Supabase** (Postgres, Auth, Storage, Row Level Security) · **Razorpay** + **Cash on Delivery** · **Tailwind CSS v4** · **GSAP** · **Sentry**.

➡️ **Setting it up or deploying? See [SETUP.md](SETUP.md).**

## Features

- **Shop:**
  - categories, plus filters for colour, price and in-stock, and sorting;
  - product pages with a zoomable gallery, colour swatches, size and "what fits", leather and care guide;
  - verified-buyer reviews and "Complete the look".
- **Colour variants** with stock per colour. Sold-out colours stay visible as "Back soon".
- **Bag and checkout:**
  - the bag works for guests and syncs to the account on sign-in;
  - Indian address checks (PIN code ↔ state, +91 mobile);
  - **pay online with 5% off** (UPI, cards, netbanking, wallets) or **Cash on Delivery**.
- **Payments are verified server-side:** Razorpay signature checks, amount re-checks, and a webhook; checkout is idempotent.
- **Accounts:** order history with a status timeline, a GST invoice (once the GST settings are set), and order tracking by order number and email.
- **Admin:** products, colours (with optional colour prices), photos, orders (ship, cancel with automatic restock, mark COD cash collected), review moderation, contact messages and newsletter.
- **Inventory** (admin + staff, mobile-friendly):
  - a stock ledger is the only way stock changes;
  - sales, cancellations and returns are recorded automatically;
  - 15-minute holds during online payment, and no overselling, even when two people buy the last piece at once;
  - receive stock, weekly count and adjustments with reasons, returns (Restock / Damaged);
  - history with CSV export, low-stock email alerts (Resend);
  - an audit log;
  - a staff role limited by the database itself.
- **Content:** Our story, Contact & FAQ, Shipping & returns, Privacy, Terms, a 404 page, and a WhatsApp button.
- **SEO and performance:**
  - metadata and Open Graph;
  - Product, Breadcrumb and Organization JSON-LD;
  - sitemap and robots;
  - AVIF/WebP images with lazy loading.
- **Security:** CSP and security headers, rate limiting, RLS on every table, no customer data sent to monitoring.

## Project map

```
src/app/            Pages and API routes (shop, products, cart, checkout, account, admin, api/checkout, api/razorpay)
src/components/     UI by area: layout, home, product, cart, checkout, order, content, admin, ui
src/lib/            Data access, cart, payments, Razorpay, config, markets (₹/GST), shipping, address rules, actions
src/types/          Database types
supabase/           SQL migrations: run 01 → 12 in order
tests/db/           Database integration tests (local Supabase in Docker)
scripts/            Image optimisation and brand-asset generation
images/             Source product photos (optimised into public/products)
```

## Scripts

| Command | |
|---|---|
| `npm run dev` | Local development at http://localhost:3000 |
| `npm run build` / `npm start` | Production build / run |
| `npm run typecheck` · `npm run lint` | Checks |
| `npm test` | Unit + database tests (needs Docker: `npx supabase start`, then `npm run test:db:setup`) |
| `npm run images` | Optimise source photos → `public/products/*.webp` |
| `npm run brand` | Regenerate icons and the social-share image |

## Design

The visual system (palette, type, components) is recorded in [DESIGN.md](DESIGN.md), and the product context in [PRODUCT.md](PRODUCT.md). Colours and fonts live in `src/app/globals.css` (`@theme`) and `src/app/layout.tsx`.
