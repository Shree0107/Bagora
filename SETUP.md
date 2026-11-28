# YALUNE — Setup & launch guide

Everything you need to run the YALUNE store locally, put it online, and start taking real orders in India.
Follow the steps in order the first time. Each step says how to check it worked.

**Stack:** Next.js 16 (App Router) · Supabase (database, login, image storage) · Razorpay (UPI, cards, netbanking, wallets) + Cash on Delivery · Vercel (hosting) · Sentry (optional error monitoring).

## Contents

1. [Accounts you need](#1-accounts-you-need)
2. [Run the store on your computer](#2-run-the-store-on-your-computer)
3. [Environment variables](#3-environment-variables)
4. [Supabase: database, login and emails](#4-supabase-database-login-and-emails)
5. [Make yourself an admin](#5-make-yourself-an-admin)
6. [Razorpay: online payments](#6-razorpay-online-payments)
7. [Cash on Delivery: how orders flow](#7-cash-on-delivery-how-orders-flow)
8. [Products and photos](#8-products-and-photos)
9. [Changing colours, fonts and store settings](#9-changing-colours-fonts-and-store-settings)
10. [Deploy to Vercel](#10-deploy-to-vercel)
11. [Error monitoring (Sentry)](#11-error-monitoring-sentry)
12. [Go-live checklist](#12-go-live-checklist)
13. [Troubleshooting](#13-troubleshooting)

---

## 1. Accounts you need

| Service | Why | Cost to start |
|---|---|---|
| [GitHub](https://github.com) | The code lives in `Shree0107/Bagora` | Free |
| [Supabase](https://supabase.com) | Database, customer accounts, product photos | Free tier (Pro recommended at launch for daily backups) |
| [Razorpay](https://razorpay.com) | Online payments | Free to test; live needs business KYC |
| [Vercel](https://vercel.com) | Hosting, HTTPS, your domain | Free tier works |
| Email provider, e.g. [Resend](https://resend.com) or [Brevo](https://www.brevo.com) | Sign-up and password-reset emails | Free tier works |
| [Sentry](https://sentry.io) (optional) | Tells you when something breaks | Free tier works |

You also need **Node.js 20 or newer** on your computer.

---

## 2. Run the store on your computer

```bash
git clone https://github.com/Shree0107/Bagora.git
cd Bagora
npm install
cp .env.example .env.local      # then fill it in (section 3)
npm run dev
```

Open <http://localhost:3000>. Until the Supabase keys are filled in you'll see a **"YALUNE is almost ready"** page. That's expected.

Useful commands:

| Command | What it does |
|---|---|
| `npm run dev` | Runs the store locally with live reload |
| `npm run build` then `npm start` | Production build, run locally |
| `npm run typecheck` / `npm run lint` | Code checks |
| `npm run images` | Optimises product photos (section 8) |
| `npm run brand` | Regenerates the icon and social-share image |

---

## 3. Environment variables

Put these in `.env.local` on your computer, and in **Vercel → Project → Settings → Environment Variables** online.
Never commit `.env.local`; git ignores it already.

| Variable | Required | Where to find it |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | ✅ | `http://localhost:3000` locally; `https://your-domain.in` in production. No trailing slash. |
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ | Supabase → **Connect** button, or **Project Settings → Data API** |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | ✅ | Supabase → **Project Settings → API Keys** (`sb_publishable_…`; older projects: the `anon` key) |
| `SUPABASE_SECRET_KEY` | ✅ | Same page, **Secret keys** (`sb_secret_…`; older projects: `service_role`). ⚠️ Bypasses all security rules: server only, never share. |
| `RAZORPAY_KEY_ID` | ✅ for online payment | Razorpay → **Account & Settings → API Keys** (`rzp_test_…` / `rzp_live_…`) |
| `RAZORPAY_KEY_SECRET` | ✅ for online payment | Same place (shown once) |
| `RAZORPAY_WEBHOOK_SECRET` | ✅ for online payment | The secret **you choose** when creating the webhook (section 6) |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | optional | Your WhatsApp number with country code, digits only, e.g. `919876543210`. Shows the chat button. |
| `NEXT_PUBLIC_SUPPORT_EMAIL` | optional | Customer-service email shown on the Contact page |
| `GSTIN` | for invoices | Your GST number. The invoice page stays hidden until all three invoice values are set. |
| `LEGAL_NAME` | for invoices | Your registered business name |
| `BUSINESS_ADDRESS` | for invoices | Registered address (printed on invoices) |
| `NEXT_PUBLIC_SENTRY_DSN` | optional | Sentry → **Project Settings → Client Keys (DSN)**. Monitoring is off while empty. |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | optional | Only for readable stack traces in Sentry (section 11) |

If Razorpay keys are missing, the checkout still works with **Cash on Delivery only**.
After changing variables: restart `npm run dev`, or redeploy on Vercel.

---

## 4. Supabase: database, login and emails

### 4a. Create the project
1. At <https://supabase.com/dashboard>, choose **New project**. Pick the region **Mumbai (ap-south-1)** for Indian customers.
2. Save the database password somewhere safe.
3. Copy the URL and keys into `.env.local` (section 3).

### 4b. Run the SQL files, in this order
In **SQL Editor → New query**, paste each file's **entire** contents and click **Run**. Each should end with *"Success. No rows returned"*.

| # | File | What it does |
|---|---|---|
| 1 | `supabase/01_schema.sql` | Tables, indexes, triggers |
| 2 | `supabase/02_rls_policies.sql` | Row Level Security: who can read and change what |
| 3 | `supabase/03_storage.sql` | The `product-images` storage bucket |
| 4 | `supabase/04_seed.sql` | Sample categories and products |
| 5 | `supabase/05_markets.sql` | Payment fields, order locks, rate limiting |
| 6 | `supabase/06_backpacks.sql` | Sample backpack |
| 7 | `supabase/07_catalogue_variants_cod.sql` | YALUNE: colour variants, product details, COD, prepaid discount, reviews, newsletter, contact, Work Bags, sample prices |
| 8 | `supabase/08_remove_france.sql` | India-only: removes the old France/EUR/Stripe data and columns |
| 9 | `supabase/09_restock_on_cancel.sql` | Puts stock back when an order is cancelled |
| 10 | `supabase/10_products_price_check.sql` | Prices can never be negative |
| 11 | `supabase/11_apply_order_stock_row_locks.sql` | Two orders can never both take the last piece |

All files are safe to run again. ⚠️ Always run them **in order**: on a new project run 1→11; on an existing one, run only the ones not yet applied.

**Tracking what has run:** from file 10 onwards, changes are also recorded in Supabase's migration history (**Database → Migrations**). For a complete history, you can baseline the whole schema once with the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started): `npx supabase login`, then `npx supabase link --project-ref <your-ref>` (asks for the database password), then `npx supabase db pull`. That writes the current schema to `supabase/migrations/`; put future changes there.

**Check:** in **Table Editor**, `categories` has 4 rows (Totes, Crossbody, Shoulder, Work Bags), `product_variants` exists, and no table shows "RLS disabled".

### 4c. Login URLs
**Authentication → URL Configuration:**
- **Site URL:** `http://localhost:3000` while developing; your live domain after launch.
- **Redirect URLs:** add `http://localhost:3000/**` and later `https://your-domain.in/**`.

**Authentication → Sign In / Providers → Email:** keep **Enable Email provider** and **Confirm email** on.

### 4d. Email templates (so links work on any device)
**Authentication → Emails → Templates:**
- **Confirm signup:**
  ```html
  <h2>Welcome to YALUNE</h2>
  <p>Please confirm your email to finish creating your account.</p>
  <p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">Confirm my email</a></p>
  <p>The quiet beauty of individuality.<br>YALUNE</p>
  ```
- **Reset password:**
  ```html
  <h2>Reset your YALUNE password</h2>
  <p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password">Choose a new password</a></p>
  <p>If you didn't ask for this, you can ignore this email.</p>
  ```

### 4e. Real email sending (required before launch)
Supabase's built-in sender only sends a few emails per hour, so sign-ups **will fail** with real customers.
1. Create an account with Resend, Brevo or Postmark, and verify your domain there.
2. In Supabase, open **Authentication → Emails → SMTP Settings**, enable **Custom SMTP**, and enter the host, port, user and password.
3. Set **Sender name** to `YALUNE` and **Sender email** to something like `hello@your-domain.in`.

> The store itself does not send order emails yet. Razorpay emails a payment receipt. Order confirmation and shipping emails are on the go-live list (section 12).

---

## 5. Make yourself an admin

1. Sign up on your own site and confirm the email.
2. In Supabase **SQL Editor**, run (with your email):
   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```
   It should say *1 row affected*.
3. Refresh the site. **Admin** appears in the menu, and `/admin` opens the dashboard.

The admin dashboard has:
- **Products:** each with its colours and stock, photos per colour, price in ₹, dimensions, "what fits", leather and hardware.
- **Orders:** with status, plus a **Mark cash collected** button for COD orders.
- **Reviews:** hide or publish.
- **Messages & newsletter:** contact-form messages, plus the subscriber list to copy into your email tool.

Customers can't make themselves admin; a database trigger blocks it.

---

## 6. Razorpay: online payments

### 6a. Eligibility
Live payments need an **Indian business** (proprietorship, partnership, LLP or company) with a business **PAN**, an **Indian bank account** in the business's name, and a website showing your contact details, prices, terms, privacy, refund and shipping policies. Complete **KYC / activation** in the Razorpay dashboard. **Test Mode** works immediately.

### 6b. Keys and webhook (Test Mode first)
1. In the Razorpay dashboard, switch on **Test Mode**, then go to **Account & Settings → API Keys → Generate Key**. Copy the Key Id and Key Secret into `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
2. Go to **Account & Settings → Webhooks → Add New Webhook** and set:
   - **URL:** `https://your-domain.in/api/razorpay/webhook`. For local testing, use a tunnel such as `ngrok http 3000`.
   - **Secret:** a long random string. Put the same value in `RAZORPAY_WEBHOOK_SECRET`.
   - **Events:** `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`.
3. Payment capture: automatic capture is recommended. The store also captures authorised payments itself.

**How a payment is confirmed:** the server creates the Razorpay order from database prices, never from the browser. After payment it:
1. checks Razorpay's signature;
2. fetches the payment from Razorpay and checks the amount and currency;
3. only then marks the order paid and takes the stock.

The webhook repeats this in case the customer closes the tab. Confirming twice has no effect.

### 6c. Prepaid discount
Online payments get **5% off** the subtotal, shown in the bag and at checkout. Change it in `src/lib/config.ts` (`PREPAID_DISCOUNT_RATE = 0.05`). Use `0` to switch it off.

### 6d. Test a purchase
1. Add a bag and check out with an Indian address, for example *12 MG Road, Bengaluru, Karnataka, 560001, mobile 9876543210*. The PIN code must match the state.
2. **Pay online:** in the Razorpay window, choose UPI and enter `success@razorpay`. Use `failure@razorpay` to test a failure.
3. You land on the "Merci." page. In **Admin → Orders**, the order shows **Razorpay · paid**, the 5% discount, and the colour's stock has gone down.

### 6e. Go live
After activation:
1. Generate **Live** keys.
2. Create the webhook again **in Live mode**, with a new secret.
3. Update the three `RAZORPAY_*` variables on Vercel and redeploy.
4. Make one small real purchase and refund it from the Razorpay dashboard.

---

## 7. Cash on Delivery: how orders flow

| Step | Who | Status |
|---|---|---|
| Customer places a COD order | Customer | **Confirmed**: the stock is reserved at once |
| You pack and hand it to the courier | Admin → order → *Shipped* | **Shipped** |
| Courier delivers and collects cash/UPI | Admin → *Delivered*, then **Mark cash collected** | **Delivered**, payment **paid** |
| Order cancelled before delivery | Admin → *Cancelled* | Stock is **put back automatically** (`09_restock_on_cancel.sql`) |

Online orders follow the same steps after **Paid**. Cancelling a paid order also puts the stock back, but **refunds are issued from the Razorpay dashboard**.

---

## 8. Products and photos

**Adding products:** go to **Admin → Products → Add product**.
1. Fill in the name, category, price in ₹ (including GST), description, dimensions, what fits, leather and hardware, and the first colour with its stock.
2. After saving, add more colours and upload photos. Each photo can be "for every colour" or for one colour only.

**Photo guidelines:**
- **Ratio 4:5**, ideally **1600 × 2000 px**, on a **warm ivory background** (`#F5F1EB`), soft daylight, bag centred.
- Several per bag: front, side, inside, worn, and a detail of leather and hardware.
- JPG/PNG/WebP/AVIF, **under 4 MB** each. The site converts them to WebP/AVIF in the right size for each phone and loads them lazily.
- Only use photos **you own**. ⚠️ `images/crossbody bags/cross1.jpg` appears to carry another brand's watermark; replace it.

**Photos still needed to replace the placeholders:**
- a **landscape hero** (≥ 2400 × 1600, set in India, a bag in natural light);
- a **briefcase** for Work Bags;
- **every colour** of every bag;
- detail and lifestyle shots.

**Sample photos in the repo:** put source files in `images/<folder>/`, list them in `scripts/images.config.json`, and run `npm run images`. That writes optimised WebP files to `public/products/`.

⚠️ **The sample catalogue is placeholder data.** Prices, dimensions, materials and descriptions from `07_catalogue_variants_cod.sql` must be replaced with your real products, or the sample products deleted, before launch.

---

## 9. Changing colours, fonts and store settings

| What | Where |
|---|---|
| Brand colours (forest, gilt, ivory, espresso…) | `src/app/globals.css`, the `@theme` block at the top. Change a value and the whole site updates. Keep text contrast ≥ 4.5:1. |
| Fonts (Cormorant Garamond + Jost) | `src/app/layout.tsx` (`next/font/google`). Change the font there; the CSS variables stay the same. |
| Logo / icons / share image | `src/components/layout/Logo.tsx`; run `npm run brand` after editing `scripts/brand-assets.mjs`. |
| Prepaid discount, return days, Instagram handle, max quantity | `src/lib/config.ts` |
| Delivery cost / free-delivery threshold / delivery estimate | `src/lib/shipping.ts` (amounts in paise: ₹1 = 100) |
| GST rate used to show the tax portion | `src/lib/markets.ts` (`includedTaxRate`, default 18%). ⚠️ Confirm with your CA. |
| Customer-facing messages | `src/lib/i18n/messages.ts` |
| Help and legal pages | `src/app/contact`, `shipping-returns`, `privacy`, `terms`, `our-story` |

---

## 10. Deploy to Vercel

1. At <https://vercel.com/new>, import `Shree0107/Bagora`. The framework is detected as Next.js.
2. Add **all** environment variables from section 3 for **Production**, with `NEXT_PUBLIC_SITE_URL=https://your-domain.in`. Click **Deploy**.
3. **Domain:** go to **Project → Settings → Domains**, add `your-domain.in` and `www.your-domain.in`, and set the DNS records Vercel shows at your registrar. HTTPS is automatic.
4. **After the first deploy:**
   - In Supabase, open **Authentication → URL Configuration**, set **Site URL** to `https://your-domain.in`, and add `https://your-domain.in/**`.
   - Create the Razorpay webhook with the production URL (section 6b).
   - Check `https://your-domain.in/sitemap.xml` and `/robots.txt`, and submit the sitemap in Google Search Console.

Every push to `main` redeploys automatically.

**Security is built in:**
- security headers on every page: CSP allowing only the site, Supabase and Razorpay; HSTS; no framing;
- Row Level Security on every table;
- server-side price, discount and stock checks;
- rate-limited checkout, payment and forms.

If you add a new third-party script or image host, allow it in `next.config.ts` (`csp`).

---

## 11. Error monitoring (Sentry)

1. Create a free Sentry account and a **Next.js** project. Copy the **DSN** into `NEXT_PUBLIC_SENTRY_DSN` on Vercel, then redeploy.
2. Sentry now reports:
   - server errors, browser errors and crashes;
   - failed Razorpay verifications and webhooks;
   - failed COD placements.
3. Optional, for readable stack traces: create an auth token and set `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and `SENTRY_PROJECT`.
4. In Sentry, set an **alert rule** to email you on new issues.

No customer data is sent: cookies, headers, user info and request bodies are all off. Browser events go through the site's own `/monitoring` address.

---

## 12. Go-live checklist

**Must do before accepting real orders**
- [ ] Place one **COD** and one **Razorpay test** order. Check totals, the 5% discount, status and stock in Admin. Cancel the COD order and check the stock comes back.
- [ ] Replace the sample catalogue (prices, dimensions, materials, descriptions) and all photos with your own.
- [ ] **Legal disclosures** (Consumer Protection (E-Commerce) Rules, 2020 and Legal Metrology):
  - seller legal name and address, customer-care contact;
  - a **grievance officer** (name, contact, response time);
  - for each product: country of origin, manufacturer/packer name and address, and an MRP statement.
- [ ] Have **Privacy** (DPDP Act 2023) and **Terms** reviewed by a lawyer. They are templates.
- [ ] Confirm the return window, damage window and refund wording in `shipping-returns` and `contact`.
- [ ] **GST:** set `GSTIN`, `LEGAL_NAME` and `BUSINESS_ADDRESS`, and confirm the rate and invoice format with your CA. The current invoice has no sequential numbering, HSN code or CGST/SGST/IGST split.
- [ ] Custom SMTP set up in Supabase, with branded templates (section 4).
- [ ] Production Supabase with SQL 01–09 run, Razorpay **live** keys and webhook, Vercel env, domain and HTTPS.

**Soon after launch**
- [ ] Order emails: confirmation, shipped and an admin alert. Not built yet.
- [ ] Courier tracking number on orders. Not built yet.
- [ ] Sentry DSN and an alert rule.
- [ ] Supabase **Pro** plan for daily backups and point-in-time recovery.
- [ ] Set `NEXT_PUBLIC_WHATSAPP_NUMBER` and `NEXT_PUBLIC_SUPPORT_EMAIL`.

---

## 13. Troubleshooting

| Problem | Fix |
|---|---|
| "YALUNE is almost ready" page | Supabase variables are missing in `.env.local` / Vercel. Restart or redeploy after adding them. |
| Shop is empty | The SQL files weren't run (section 4b), products are hidden (*Visible in shop* off), or they have no price. |
| `column … does not exist` / `relation "product_variants" does not exist` | A migration is missing. Run the next SQL file in order (07 → 11). |
| "Pay online" is greyed out | Razorpay variables are missing. COD still works. |
| Payment succeeded but order still "Awaiting payment" | Check the Razorpay webhook URL and secret, and the webhook's delivery logs in Razorpay. Errors also appear in Sentry. |
| Sign-up email never arrives | Set up custom SMTP (section 4e) and check spam. |
| Confirmation link says it expired / doesn't work on phone | Update the email templates (section 4d) and the Redirect URLs (section 4c). |
| A third-party script or image is blocked | Add its domain to the CSP in `next.config.ts`. |
| Admin link missing | Run the `update public.profiles set role = 'admin'` query for your email, then sign out and in again. |
