/**
 * Inventory helpers shared by the shop and the admin panel. Pure functions,
 * safe on server and client. The rules themselves live in the database
 * (supabase/12_inventory.sql); these only format and parse.
 */

/** Movement types, in the order the admin panel lists them. */
export const MOVEMENT_TYPES = [
  "purchase_receipt",
  "sale",
  "cancellation",
  "return_restock",
  "damaged",
  "adjustment",
] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

export const MOVEMENT_LABELS: Record<MovementType, string> = {
  purchase_receipt: "Received",
  sale: "Sale",
  cancellation: "Cancellation",
  return_restock: "Return restocked",
  damaged: "Damaged",
  adjustment: "Adjustment",
};

export function isMovementType(v: unknown): v is MovementType {
  return typeof v === "string" && (MOVEMENT_TYPES as readonly string[]).includes(v);
}

/** Customers see "Only X left" at or below this many pieces. */
export const SHOP_LOW_STOCK = 5;

export const SKU_PATTERN = /^YAL-[A-Z0-9]+-[A-Z0-9]+$/;
export const isValidSku = (sku: string) => SKU_PATTERN.test(sku);

/** What a shopper can buy now: on hand minus pieces held in other checkouts. */
export function availableStock(v: { stock_on_hand: number; reserved_quantity: number }): number {
  return Math.max(0, v.stock_on_hand - v.reserved_quantity);
}

/** Storefront availability line for one colour. */
export function shopAvailability(available: number): { state: "out" | "low" | "in"; text: string | null } {
  if (available <= 0) return { state: "out", text: "Out of stock" };
  if (available <= SHOP_LOW_STOCK) return { state: "low", text: `Only ${available} left` };
  return { state: "in", text: null };
}

/** Admin badge for a colour against the configured low-stock threshold. */
export function stockLevel(available: number, threshold: number): "out" | "low" | "ok" {
  if (available <= 0) return "out";
  if (available <= threshold) return "low";
  return "ok";
}

/**
 * The database refuses an oversell with `insufficient_stock: Bag – Colour, …`.
 * Returns the bag names, or null when the message is about something else.
 */
export function parseStockError(message: string | null | undefined): string[] | null {
  const m = /insufficient_stock:\s*(.+)$/m.exec(message ?? "");
  if (!m) return null;
  return m[1]
    .split(/,\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** A shopper-facing sentence for a sold-out checkout. */
export function soldOutMessage(names: string[]): string {
  if (names.length === 0) return "One of your bags has just sold out. Please review your bag and try again.";
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  return `Sorry, ${list} just sold out. Please review your bag and try again.`;
}

/** Friendly text for errors raised by the stock functions (admin panel). */
export function stockActionError(message: string): string {
  const names = parseStockError(message);
  if (names) return `Not enough stock: ${names.join(", ")}. Stock can't go below zero or below pieces held in checkouts.`;
  const limit = /adjust_limit:\s*(.+)$/m.exec(message);
  if (limit) return limit[1];
  const ret = /return_exceeds_sold:\s*(.+)$/m.exec(message);
  if (ret) return `You can't return more pieces than were sold on this line (${ret[1]}).`;
  if (/permission denied|42501/.test(message)) return "You don't have permission to do that.";
  return message.replace(/^.*?ERROR:\s*/, "");
}

// ---------------------------------------------------------------------------
// Movement history filters (URL ⇄ query)
// ---------------------------------------------------------------------------
export type MovementFilters = {
  variant: string | null;
  type: MovementType | null;
  user: string | null;
  from: string | null; // YYYY-MM-DD
  to: string | null; // YYYY-MM-DD, inclusive
  page: number;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

type Params = Record<string, string | string[] | undefined> | URLSearchParams;
const get = (p: Params, k: string): string | undefined => {
  const v = p instanceof URLSearchParams ? (p.get(k) ?? undefined) : p[k];
  return Array.isArray(v) ? v[0] : v;
};

export function parseMovementFilters(p: Params): MovementFilters {
  const variant = get(p, "variant");
  const type = get(p, "type");
  const user = get(p, "user");
  const from = get(p, "from");
  const to = get(p, "to");
  const page = Number.parseInt(get(p, "page") ?? "1", 10);
  return {
    variant: variant && UUID.test(variant) ? variant : null,
    type: isMovementType(type) ? type : null,
    user: user && UUID.test(user) ? user : null,
    from: from && DAY.test(from) && !Number.isNaN(Date.parse(from)) ? from : null,
    to: to && DAY.test(to) && !Number.isNaN(Date.parse(to)) ? to : null,
    page: Number.isFinite(page) && page > 0 ? Math.min(page, 10000) : 1,
  };
}

/** Date bounds in India time for a YYYY-MM-DD filter (to is inclusive). */
export function dayBounds(f: Pick<MovementFilters, "from" | "to">): { gte?: string; lt?: string } {
  const out: { gte?: string; lt?: string } = {};
  if (f.from) out.gte = new Date(`${f.from}T00:00:00+05:30`).toISOString();
  if (f.to) out.lt = new Date(new Date(`${f.to}T00:00:00+05:30`).getTime() + 86_400_000).toISOString();
  return out;
}

export function filtersToQuery(f: Partial<MovementFilters>): string {
  const q = new URLSearchParams();
  for (const k of ["variant", "type", "user", "from", "to"] as const) {
    const v = f[k];
    if (v) q.set(k, v);
  }
  if (f.page && f.page > 1) q.set("page", String(f.page));
  const s = q.toString();
  return s ? `?${s}` : "";
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------
/** One CSV cell: quoted when needed; text that a spreadsheet would run as a formula is neutralised. */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  let s = value instanceof Date ? value.toISOString() : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv<T extends Record<string, unknown>>(rows: T[], columns: { key: keyof T; label: string }[]): string {
  const head = columns.map((c) => csvCell(c.label)).join(",");
  const body = rows.map((r) => columns.map((c) => csvCell(r[c.key])).join(","));
  return [head, ...body].join("\r\n") + "\r\n";
}
