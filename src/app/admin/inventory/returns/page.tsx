import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, orderNumber } from "@/lib/format";
import { ReturnDecision } from "@/components/admin/inventory/StockForms";

export const metadata: Metadata = { title: "Returns" };

type Joined = {
  sku: string;
  colour_name: string;
  products: { name: string } | null;
} | null;
type Person = { full_name: string | null; email: string } | null;

export default async function ReturnsPage() {
  await requireStaff();
  const supabase = await createClient();
  const select =
    "id, order_id, quantity, status, note, decision_note, created_at, processed_at, product_variants(sku, colour_name, products(name)), created:profiles!order_returns_created_by_fkey(full_name, email), processed:profiles!order_returns_processed_by_fkey(full_name, email)";
  const [pending, done] = await Promise.all([
    supabase.from("order_returns").select(select).eq("status", "pending").order("created_at"),
    supabase.from("order_returns").select(select).neq("status", "pending").order("processed_at", { ascending: false }).limit(20),
  ]);
  const who = (p: unknown) => {
    const x = p as Person;
    return x ? x.full_name || x.email : "—";
  };

  return (
    <div className="space-y-12">
      <div>
        <h1 className="font-display text-4xl text-espresso">Returns</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Returns are recorded on the order page (Orders → the order → Record return) when a parcel comes back. Inspect
          each bag, then choose <strong className="font-medium text-espresso">Restock</strong> to put it back on sale, or{" "}
          <strong className="font-medium text-espresso">Damaged</strong> if it can&apos;t be sold. Refunds are still issued in
          Razorpay.
        </p>
      </div>

      <section aria-labelledby="pending">
        <h2 id="pending" className="font-display text-2xl text-espresso">
          Waiting for a decision {pending.data?.length ? <span className="tabular text-muted">({pending.data.length})</span> : null}
        </h2>
        {(pending.data?.length ?? 0) === 0 ? (
          <p className="mt-3 text-sm text-muted">No returns waiting.</p>
        ) : (
          <ul className="mt-4 grid gap-4 md:grid-cols-2">
            {pending.data!.map((r) => {
              const v = r.product_variants as unknown as Joined;
              return (
                <li key={r.id} className="border border-line p-5">
                  <p className="text-espresso">
                    <span className="tabular">{r.quantity} ×</span> {v?.products?.name} – {v?.colour_name}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    <Link href={`/admin/orders/${r.order_id}`} className="underline underline-offset-4">
                      Order {orderNumber(r.order_id)}
                    </Link>{" "}
                    · {v?.sku} · recorded {formatDateTime(r.created_at)} by {who(r.created)}
                  </p>
                  {r.note && <p className="mt-2 text-sm text-muted">“{r.note}”</p>}
                  <div className="mt-4">
                    <ReturnDecision returnId={r.id} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="done">
        <h2 id="done" className="font-display text-2xl text-espresso">
          Recently processed
        </h2>
        {(done.data?.length ?? 0) === 0 ? (
          <p className="mt-3 text-sm text-muted">Nothing processed yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
            {done.data!.map((r) => {
              const v = r.product_variants as unknown as Joined;
              return (
                <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                  <span>
                    <span className={r.status === "restocked" ? "text-success" : "text-danger"}>
                      {r.status === "restocked" ? "Restocked" : "Damaged"}
                    </span>{" "}
                    <span className="tabular">{r.quantity} ×</span> {v?.products?.name} – {v?.colour_name}
                    {r.decision_note && <span className="text-muted"> · {r.decision_note}</span>}
                  </span>
                  <span className="text-xs text-muted">
                    {orderNumber(r.order_id)} · {r.processed_at ? formatDateTime(r.processed_at) : ""} · {who(r.processed)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
