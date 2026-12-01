import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getStockRows, toPicker } from "@/lib/data/inventory";
import { formatDateTime } from "@/lib/format";
import { ReceiveForm } from "@/components/admin/inventory/StockForms";

export const metadata: Metadata = { title: "Receive stock" };

export default async function ReceiveStockPage({ searchParams }: PageProps<"/admin/inventory/receive">) {
  await requireStaff();
  const { variant } = await searchParams;
  const supabase = await createClient();
  const [rows, recent] = await Promise.all([
    getStockRows(),
    supabase
      .from("inventory_movements")
      .select("id, quantity, reference, created_at, product_variants(sku, colour_name, products(name)), profiles(full_name, email)")
      .eq("type", "purchase_receipt")
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  return (
    <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="max-w-2xl">
        <h1 className="font-display text-4xl text-espresso">Receive stock</h1>
        <p className="mt-2 mb-8 text-sm text-muted">
          A delivery arrived from the workshop: choose the bag and colour, count the pieces, and copy the delivery note
          number. The stock goes up straight away and the receipt is kept in History with your name.
        </p>
        <ReceiveForm models={toPicker(rows)} defaultVariantId={typeof variant === "string" ? variant : null} />
      </div>

      <aside>
        <h2 className="font-display text-2xl text-espresso">Last deliveries</h2>
        {(recent.data?.length ?? 0) === 0 ? (
          <p className="mt-3 text-sm text-muted">Nothing received yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
            {recent.data!.map((m) => {
              const v = m.product_variants as unknown as { sku: string; colour_name: string; products: { name: string } | null } | null;
              const by = m.profiles as unknown as { full_name: string | null; email: string } | null;
              return (
                <li key={m.id} className="py-3">
                  <p className="text-espresso">
                    <span className="tabular">+{m.quantity}</span> · {v?.products?.name} – {v?.colour_name}
                  </p>
                  <p className="text-xs text-muted">
                    {m.reference} · {formatDateTime(m.created_at)}
                    {by && ` · ${by.full_name || by.email}`}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
        <Link href="/admin/inventory/movements?type=purchase_receipt" className="mt-3 inline-block text-sm text-forest underline decoration-gilt underline-offset-4">
          All receipts
        </Link>
      </aside>
    </div>
  );
}
