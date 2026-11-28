/** Store-wide settings. Currency/GST live in lib/markets.ts, shipping in lib/shipping.ts. */

export const STORE_NAME = "YALUNE";
export const STORE_TAGLINE = "The quiet beauty of individuality.";
/** Footer brand line. */
export const STORE_ORIGIN_LINE = "Imagined in Paris, crafted in India.";

/** Max quantity of a single colour of a bag per order. */
export const MAX_QTY_PER_ITEM = 10;

/**
 * Discount for paying online (Razorpay) instead of Cash on Delivery.
 * 0.05 = 5% of the subtotal, rounded to the nearest rupee.
 */
export const PREPAID_DISCOUNT_RATE = 0.05;

/** Returns window shown to customers (days after delivery). */
export const RETURN_DAYS = 7;

/** Instagram handle without the @. Real account name: change it here when the account is renamed. */
export const INSTAGRAM_HANDLE = "laveraneparis";

/** Name of the Supabase Storage bucket for product images (see 03_storage.sql). */
export const PRODUCT_IMAGES_BUCKET = "product-images";
