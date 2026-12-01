import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { MOVEMENT_LABELS, dayBounds, parseMovementFilters, toCsv } from "@/lib/inventory";
import { orderNumber } from "@/lib/format";

/**
 * Admin-only CSV export of the stock history, with the same filters as the
 * History page. Staff can read history on screen but not export it. Every
 * export is written to the audit log.
 */
const MAX_ROWS = 20000;

export async function GET(request: Request) {
  const profile = await getCurrentProfile();
  if (profile?.role !== "admin") return new NextResponse("Not found", { status: 404 });

  const f = parseMovementFilters(new URL(request.url).searchParams);
  const supabase = await createClient();

  type Row = Record<string, string | number | null>;
  const out: Row[] = [];
  for (let from = 0; from < MAX_ROWS; from += 1000) {
    let q = supabase
      .from("inventory_movements")
      .select(
        "id, created_at, type, quantity, balance_after, reference, reason, order_id, product_variants(sku, colour_name, products(name)), profiles(full_name, email)",
      )
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + 999);
    if (f.variant) q = q.eq("variant_id", f.variant);
    if (f.type) q = q.eq("type", f.type);
    if (f.user) q = q.eq("created_by", f.user);
    const b = dayBounds(f);
    if (b.gte) q = q.gte("created_at", b.gte);
    if (b.lt) q = q.lt("created_at", b.lt);
    const { data, error } = await q;
    if (error) return new NextResponse(error.message, { status: 500 });
    for (const m of data) {
      const v = m.product_variants as unknown as { sku: string; colour_name: string; products: { name: string } | null } | null;
      const by = m.profiles as unknown as { full_name: string | null; email: string } | null;
      out.push({
        date: new Date(m.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour12: false }),
        sku: v?.sku ?? "",
        bag: v?.products?.name ?? "",
        colour: v?.colour_name ?? "",
        type: MOVEMENT_LABELS[m.type],
        quantity: m.quantity,
        balance: m.balance_after,
        order: m.order_id ? orderNumber(m.order_id) : "",
        reference: m.reference,
        reason: m.reason,
        by: by ? by.full_name || by.email : "System",
      });
    }
    if (data.length < 1000) break;
  }

  await supabase.rpc("log_admin_action", {
    p_action: "export",
    p_entity: "inventory_movements",
    p_details: { filters: { ...f, page: undefined }, rows: out.length },
  });

  const csv = toCsv(out, [
    { key: "date", label: "Date (IST)" },
    { key: "sku", label: "SKU" },
    { key: "bag", label: "Bag" },
    { key: "colour", label: "Colour" },
    { key: "type", label: "Type" },
    { key: "quantity", label: "Quantity" },
    { key: "balance", label: "Stock after" },
    { key: "order", label: "Order" },
    { key: "reference", label: "Reference" },
    { key: "reason", label: "Reason" },
    { key: "by", label: "By" },
  ]);
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(`﻿${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="yalune-stock-history-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
