"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { requireAdmin, requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { stockActionError } from "@/lib/inventory";
import { flushStockAlerts } from "@/lib/stock-alerts";
import type { FormState } from "@/lib/auth-actions";

/**
 * Stock actions for the shop team. Each one checks the role here, then calls
 * a database function AS THE SIGNED-IN USER, so the database checks the role
 * again, records who did it, and refuses anything the role may not do.
 */

const uuid = z.uuid("Choose a bag and colour.");
const qty = (max = 100000) =>
  z.coerce.number({ error: "Enter a number." }).int("Whole pieces only.").min(1, "At least 1 piece.").max(max);
const text = (min: number, max: number, msg: string) => z.string().trim().min(min, msg).max(max);

function refresh() {
  revalidatePath("/admin/inventory", "layout");
  revalidatePath("/", "layout");
  after(() => flushStockAlerts().catch(() => {}));
}

async function label(variantId: string): Promise<string> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("product_variants")
    .select("colour_name, products(name)")
    .eq("id", variantId)
    .maybeSingle();
  const p = data?.products as unknown as { name: string } | null;
  return data ? `${p?.name ?? "Bag"} – ${data.colour_name}` : "that colour";
}

/** Stock arrived: + pieces, with the supplier's delivery note. Staff and admin. */
export async function receiveStockAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStaff();
  const parsed = z
    .object({
      variantId: uuid,
      quantity: qty(),
      deliveryNote: text(2, 200, "Enter the delivery note or supplier reference."),
      reason: z.string().trim().max(500).optional(),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const v = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("receive_stock", {
    p_variant_id: v.variantId,
    p_quantity: v.quantity,
    p_delivery_note: v.deliveryNote,
    p_reason: v.reason || null,
  });
  if (error) return { error: stockActionError(error.message) };
  refresh();
  return { success: `Received ${v.quantity} × ${await label(v.variantId)}. On hand now: ${data}.` };
}

/**
 * Adjust: +/− pieces with a reason, or a weekly count (enter what's on the
 * shelf), or a write-off of pieces damaged in storage. Staff are limited to
 * small changes (Settings → staff limit); the database enforces it.
 */
export async function adjustStockAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStaff();
  const parsed = z
    .discriminatedUnion("mode", [
      z.object({
        mode: z.literal("adjust"),
        variantId: uuid,
        direction: z.enum(["add", "remove"]),
        quantity: qty(),
        reason: text(3, 500, "A reason is required for every adjustment."),
      }),
      z.object({
        mode: z.literal("count"),
        variantId: uuid,
        counted: z.coerce.number({ error: "Enter the number counted." }).int().min(0, "0 or more.").max(100000),
        reason: z.string().trim().max(400).optional(),
      }),
      z.object({
        mode: z.literal("damaged"),
        variantId: uuid,
        quantity: qty(),
        reason: text(3, 500, "Say what happened (e.g. water damage in storage)."),
      }),
    ])
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const v = parsed.data;
  const supabase = await createClient();
  const name = await label(v.variantId);

  if (v.mode === "count") {
    const { data: before } = await supabase.from("product_variants").select("stock_on_hand").eq("id", v.variantId).maybeSingle();
    const { data, error } = await supabase.rpc("count_stock", {
      p_variant_id: v.variantId,
      p_counted: v.counted,
      p_reason: v.reason || "Weekly stock count",
    });
    if (error) return { error: stockActionError(error.message) };
    refresh();
    const diff = before ? v.counted - before.stock_on_hand : 0;
    return {
      success:
        diff === 0
          ? `${name}: count matches (${data}). Nothing to change.`
          : `${name}: recorded ${diff > 0 ? "+" : ""}${diff}. On hand now: ${data}.`,
    };
  }

  if (v.mode === "damaged") {
    const { data, error } = await supabase.rpc("write_off_damaged", {
      p_variant_id: v.variantId,
      p_quantity: v.quantity,
      p_reason: v.reason,
    });
    if (error) return { error: stockActionError(error.message) };
    refresh();
    return { success: `Wrote off ${v.quantity} × ${name} as damaged. On hand now: ${data}.` };
  }

  const delta = v.direction === "add" ? v.quantity : -v.quantity;
  const { data, error } = await supabase.rpc("adjust_stock", {
    p_variant_id: v.variantId,
    p_delta: delta,
    p_reason: v.reason,
  });
  if (error) return { error: stockActionError(error.message) };
  refresh();
  return { success: `${name}: ${delta > 0 ? "+" : ""}${delta}. On hand now: ${data}.` };
}

/** A parcel came back: record which line and how many. Staff and admin. */
export async function createReturnAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStaff();
  const parsed = z
    .object({
      orderId: z.uuid(),
      orderItemId: z.uuid("Choose the bag that came back."),
      quantity: qty(100),
      note: z.string().trim().max(500).optional(),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_return", {
    p_order_item_id: v.orderItemId,
    p_quantity: v.quantity,
    p_note: v.note || null,
  });
  if (error) return { error: stockActionError(error.message) };
  revalidatePath(`/admin/orders/${v.orderId}`);
  revalidatePath("/admin/inventory/returns");
  return { success: "Return recorded. Inspect the bag, then choose Restock or Damaged in Returns." };
}

/** Restock (back on sale) or Damaged (written off) for a pending return. */
export async function processReturnAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStaff();
  const parsed = z
    .object({
      returnId: z.uuid(),
      decision: z.enum(["restock", "damaged"]),
      note: z.string().trim().max(500).optional(),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Choose Restock or Damaged." };
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("process_return", {
    p_return_id: v.returnId,
    p_decision: v.decision,
    p_note: v.note || null,
  });
  if (error) return { error: stockActionError(error.message) };
  refresh();
  return { success: v.decision === "restock" ? "Restocked: back on sale." : "Marked damaged. Stock unchanged." };
}

/** Admin only: low-stock threshold and how much staff may adjust at once. */
export async function saveStockSettingsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = z
    .object({
      lowStockThreshold: z.coerce.number().int().min(0, "0 or more.").max(10000),
      staffAdjustLimit: z.coerce.number().int().min(0, "0 or more.").max(100000),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the numbers." };
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("store_settings")
    .update(
      { low_stock_threshold: parsed.data.lowStockThreshold, staff_adjust_limit: parsed.data.staffAdjustLimit },
      { count: "exact" },
    )
    .eq("id", true);
  if (error || count === 0) return { error: error?.message ?? "Only an admin can change settings." };
  revalidatePath("/admin/inventory", "layout");
  return { success: "Settings saved." };
}
