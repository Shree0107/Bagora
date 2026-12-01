import { requireStaff } from "@/lib/auth";
import { getStoreSettings } from "@/lib/data/inventory";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/markets";
import { button } from "@/components/ui/styles";

export default async function AdminHomePage() {
  const { isAdmin } = await requireStaff();
  const supabase = await createClient();
  const { low_stock_threshold: threshold } = await getStoreSettings();
  const [products, lowStock, toShip, revenue, messages, returns] = await Promise.all([
    supabase.from("products").select("id", { count: "exact", head: true }),
    supabase.from("product_variants").select("id", { count: "exact", head: true }).lte("available", threshold).eq("is_active", true),
    supabase.from("orders").select("id", { count: "exact", head: true }).in("status", ["paid", "confirmed"]),
    supabase.from("orders").select("total_cents").eq("payment_status", "paid").eq("currency", "inr"),
    supabase.from("contact_messages").select("id", { count: "exact", head: true }).eq("handled", false),
    supabase.from("order_returns").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);

  const received = (revenue.data ?? []).reduce((s, o) => s + o.total_cents, 0);
  const stats = [
    { label: `Colours low on stock (≤ ${threshold})`, value: String(lowStock.count ?? 0), href: "/admin/inventory?level=low", staff: true },
    { label: "Orders to ship", value: String(toShip.count ?? 0), href: "/admin/orders?status=paid", staff: true },
    { label: "Returns to process", value: String(returns.count ?? 0), href: "/admin/inventory/returns", staff: true },
    { label: "Products", value: String(products.count ?? 0), href: "/admin/products", staff: false },
    { label: "Unhandled messages", value: String(messages.count ?? 0), href: "/admin/messages", staff: false },
    { label: "Revenue received", value: formatMoney(received), href: "/admin/orders", staff: false },
  ].filter((s) => isAdmin || s.staff);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-4xl text-espresso">Overview</h1>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/inventory/receive" className={isAdmin ? button.secondary : button.primary}>
            Receive stock
          </Link>
          {isAdmin && (
            <Link href="/admin/products/new" className={button.primary}>
              Add product
            </Link>
          )}
        </div>
      </div>
      <div className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-3">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="border border-line bg-ivory-deep/50 p-6 hover:border-forest">
            <p className="text-xs uppercase tracking-[0.15em] text-muted">{s.label}</p>
            <p className="tabular mt-3 font-display text-3xl text-espresso">{s.value}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
