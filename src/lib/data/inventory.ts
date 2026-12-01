import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { StoreSettings } from "@/types/database";

/**
 * Reads for the inventory screens. They run as the signed-in admin/staff
 * user, so RLS decides what comes back (customers get nothing).
 */

export type StockRow = {
  variantId: string;
  productId: string;
  productName: string;
  productActive: boolean;
  category: string | null;
  colour: string;
  colourHex: string;
  sku: string;
  onHand: number;
  reserved: number;
  available: number;
  active: boolean;
  priceOverride: number | null;
};

export async function getStockRows(): Promise<StockRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("product_variants")
    .select(
      "id, product_id, colour_name, colour_hex, sku, stock_on_hand, reserved_quantity, available, is_active, price_inr_paise, sort_order, products!inner(name, is_active, categories(name))",
    )
    .order("sort_order");
  if (error) throw new Error(error.message);
  return (data ?? [])
    .map((v) => {
      const p = v.products as unknown as { name: string; is_active: boolean; categories: { name: string } | null };
      return {
        variantId: v.id,
        productId: v.product_id,
        productName: p.name,
        productActive: p.is_active,
        category: p.categories?.name ?? null,
        colour: v.colour_name,
        colourHex: v.colour_hex,
        sku: v.sku,
        onHand: v.stock_on_hand,
        reserved: v.reserved_quantity,
        available: v.available,
        active: v.is_active,
        priceOverride: v.price_inr_paise,
      };
    })
    .sort((a, b) => a.productName.localeCompare(b.productName) || a.colour.localeCompare(b.colour));
}

/** Models with their colours, for the Receive / Adjust pickers. */
export type PickerModel = { id: string; name: string; colours: { id: string; name: string; sku: string; onHand: number; available: number }[] };

export function toPicker(rows: StockRow[]): PickerModel[] {
  const map = new Map<string, PickerModel>();
  for (const r of rows) {
    const m = map.get(r.productId) ?? { id: r.productId, name: r.productName, colours: [] };
    m.colours.push({ id: r.variantId, name: r.colour, sku: r.sku, onHand: r.onHand, available: r.available });
    map.set(r.productId, m);
  }
  return [...map.values()];
}

export async function getStoreSettings(): Promise<StoreSettings> {
  const supabase = await createClient();
  const { data } = await supabase.from("store_settings").select("*").eq("id", true).maybeSingle();
  return (
    data ?? {
      id: true,
      low_stock_threshold: 10,
      staff_adjust_limit: 5,
      reservation_minutes: 15,
      updated_at: new Date(0).toISOString(),
      updated_by: null,
    }
  );
}

/** Names of the shop team (admins + staff) for history filters and "by" columns. */
export async function getTeam(): Promise<{ id: string; name: string; role: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name, email, role").in("role", ["admin", "staff"]);
  return (data ?? []).map((p) => ({ id: p.id, name: p.full_name || p.email, role: p.role }));
}
