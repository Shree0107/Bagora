/**
 * YALUNE sells in India only: INR, English, Razorpay + Cash on Delivery.
 * Safe to import on server AND client.
 *
 * Prices are stored in products.price_inr_paise (INR paise, GST included).
 * All amounts are integers in paise (₹1 = 100 paise).
 *
 * The `market` / `lang` names are kept so older call sites stay simple; there
 * is exactly one of each.
 */

export type Market = "in";
export type Lang = "en";
export type Currency = "inr";

export const MARKET = {
  code: "in" as Market,
  country: "IN" as const,
  name: "India",
  currency: "inr" as Currency,
  /**
   * GST already INCLUDED in prices (used to record the tax portion on each
   * order). ⚠️ Confirm the rate for your products (HSN code) with your
   * accountant before going live.
   */
  includedTaxRate: 0.18,
};

export const DEFAULT_MARKET: Market = "in";

/**
 * Price (paise, GST incl.), or null if the model isn't for sale. Pass the
 * colour to apply its own price when it has one (else the model's price).
 */
export function priceFor(
  product: { price_inr_paise: number | null },
  variant?: { price_inr_paise?: number | null } | null,
): number | null {
  if (product.price_inr_paise === null) return null;
  return variant?.price_inr_paise ?? product.price_inr_paise;
}

/** Pay-online saving: PREPAID_DISCOUNT_RATE of the subtotal, rounded to the rupee. */
export function prepaidDiscount(subtotal: number, rate = 0.05): number {
  return Math.round((subtotal * rate) / 100) * 100;
}

/** GST included in a GST-inclusive total, rounded to the paisa. */
export function includedTax(total: number): number {
  return Math.round(total - total / (1 + MARKET.includedTaxRate));
}

export const PROVIDER_NAME = { razorpay: "Razorpay", cod: "Cash on Delivery" } as const;

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const inrWhole = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

/** 459000 -> "₹4,590" · 459050 -> "₹4,590.50". Always INR. */
export function formatMoney(minor: number): string {
  return (minor % 100 === 0 ? inrWhole : inr).format(minor / 100);
}
