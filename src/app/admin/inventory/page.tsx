import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getStockRows, getStoreSettings, type StockRow } from "@/lib/data/inventory";
import { stockLevel } from "@/lib/inventory";
import { formatDateTime, orderNumber } from "@/lib/format";
import { StockSettingsForm } from "@/components/admin/inventory/StockForms";
import { button, input, label } from "@/components/ui/styles";

export const metadata: Metadata = { title: "Stock" };

const LEVEL_FILTERS = [
  { value: "all", label: "All" },
  { value: "low", label: "Low" },
  { value: "out", label: "Out of stock" },
] as const;

const BADGE = {
  out: "border-danger/40 bg-danger/5 text-danger",
  low: "border-gilt bg-gilt/10 text-espresso",
  ok: "border-line text-muted",
} as const;
const BADGE_TEXT = { out: "Out", low: "Low", ok: "OK" } as const;

export default async function StockDashboardPage({ searchParams }: PageProps<"/admin/inventory">) {
  const { isAdmin } = await requireStaff();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 60) : "";
  const category = typeof sp.category === "string" ? sp.category : "";
  const level = LEVEL_FILTERS.find((f) => f.value === sp.level)?.value ?? "all";

  const supabase = await createClient();
  const [rows, settings, alerts, conflicts, pendingReturns] = await Promise.all([
    getStockRows(),
    getStoreSettings(),
    supabase
      .from("stock_alerts")
      .select("id, kind, balance, created_at, sent_at, error, product_variants(sku, colour_name, products(name))")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase.from("orders").select("id, created_at").eq("stock_conflict", true).neq("status", "cancelled").limit(20),
    supabase.from("order_returns").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);
  const threshold = settings.low_stock_threshold;

  const categories = [...new Set(rows.map((r) => r.category).filter((c): c is string => Boolean(c)))].sort();
  const needle = q.toLowerCase();
  const shown = rows.filter((r) => {
    if (needle && !`${r.productName} ${r.colour} ${r.sku}`.toLowerCase().includes(needle)) return false;
    if (category && r.category !== category) return false;
    const lv = stockLevel(r.available, threshold);
    if (level === "low") return lv === "low" || lv === "out";
    if (level === "out") return lv === "out";
    return true;
  });

  const totals = rows.reduce(
    (t, r) => {
      if (!r.active || !r.productActive) return t;
      const lv = stockLevel(r.available, threshold);
      return { pieces: t.pieces + r.onHand, held: t.held + r.reserved, low: t.low + (lv === "low" ? 1 : 0), out: t.out + (lv === "out" ? 1 : 0) };
    },
    { pieces: 0, held: 0, low: 0, out: 0 },
  );

  const qs = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ ...(q && { q }), ...(category && { category }), ...(level !== "all" && { level }), ...patch });
    for (const [k, v] of [...p]) if (!v || (k === "level" && v === "all")) p.delete(k);
    const s = p.toString();
    return s ? `/admin/inventory?${s}` : "/admin/inventory";
  };

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl text-espresso">Stock</h1>
          <p className="mt-1 text-sm text-muted">Every bag and colour. Low-stock alert at {threshold} pieces or fewer.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/inventory/receive" className={`${button.primary} ${button.small}`}>
            Receive stock
          </Link>
          <Link href="/admin/inventory/adjust" className={`${button.secondary} ${button.small}`}>
            Weekly count
          </Link>
        </div>
      </div>

      {(conflicts.data?.length ?? 0) > 0 && (
        <div role="alert" className="border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
          <p>
            {conflicts.data!.length === 1 ? "A paid order" : `${conflicts.data!.length} paid orders`} could not be fully
            filled because the stock was already gone. Refund or restock, then contact the customer:
          </p>
          <ul className="mt-2 flex flex-wrap gap-3">
            {conflicts.data!.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/orders/${o.id}`} className="underline underline-offset-4">
                  {orderNumber(o.id)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { k: "Pieces on hand", v: totals.pieces, href: qs({ level: "all" }) },
          { k: "Held in checkouts", v: totals.held, href: qs({ level: "all" }) },
          { k: `Low (≤ ${threshold})`, v: totals.low, href: qs({ level: "low" }) },
          { k: "Out of stock", v: totals.out, href: qs({ level: "out" }) },
        ].map((s) => (
          <Link key={s.k} href={s.href} className="border border-line bg-ivory-deep/50 p-4 hover:border-forest">
            <dt className="text-xs uppercase tracking-[0.15em] text-muted">{s.k}</dt>
            <dd className="tabular mt-2 font-display text-3xl text-espresso">{s.v}</dd>
          </Link>
        ))}
      </dl>
      {(pendingReturns.count ?? 0) > 0 && (
        <p className="text-sm">
          <Link href="/admin/inventory/returns" className="text-forest underline decoration-gilt underline-offset-4">
            {pendingReturns.count} return{pendingReturns.count === 1 ? "" : "s"} waiting for Restock / Damaged
          </Link>
        </p>
      )}

      <section aria-labelledby="stock-table">
        <h2 id="stock-table" className="sr-only">
          Stock by colour
        </h2>
        <form className="grid gap-3 sm:grid-cols-[1fr_12rem_auto]" role="search">
          <div>
            <label htmlFor="q" className="sr-only">
              Search
            </label>
            <input id="q" name="q" type="search" defaultValue={q} placeholder="Search bag, colour or SKU" className={input} />
          </div>
          <div>
            <label htmlFor="category" className="sr-only">
              Category
            </label>
            <select id="category" name="category" defaultValue={category} className={input}>
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          {level !== "all" && <input type="hidden" name="level" value={level} />}
          <button type="submit" className={`${button.secondary} ${button.small}`}>
            Search
          </button>
        </form>

        <div className="mt-4 flex flex-wrap gap-2" aria-label="Stock level">
          {LEVEL_FILTERS.map((f) => (
            <Link
              key={f.value}
              href={qs({ level: f.value })}
              aria-current={level === f.value ? "true" : undefined}
              className={`border px-3 py-1.5 text-sm ${level === f.value ? "border-forest bg-forest text-ivory" : "border-line text-espresso hover:border-forest"}`}
            >
              {f.label}
            </Link>
          ))}
        </div>

        {shown.length === 0 ? (
          <p className="mt-8 text-muted">No colours match. {(q || category || level !== "all") && <Link href="/admin/inventory" className="text-forest underline underline-offset-4">Clear filters</Link>}</p>
        ) : (
          <>
            {/* Phone: one card per colour */}
            <ul className="mt-6 space-y-3 md:hidden">
              {shown.map((r) => (
                <StockCard key={r.variantId} row={r} threshold={threshold} />
              ))}
            </ul>

            {/* Tablet / desktop: table */}
            <div className="mt-6 hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-sand text-xs uppercase tracking-wider text-muted">
                  <tr>
                    <th className="py-3 pr-4 font-medium">Bag · colour</th>
                    <th className="py-3 pr-4 font-medium">SKU</th>
                    <th className="py-3 pr-4 text-right font-medium">On hand</th>
                    <th className="py-3 pr-4 text-right font-medium">Held</th>
                    <th className="py-3 pr-4 text-right font-medium">Available</th>
                    <th className="py-3 pr-4 font-medium">Level</th>
                    <th className="py-3 font-medium">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => {
                    const lv = stockLevel(r.available, threshold);
                    return (
                      <tr key={r.variantId} className="border-b border-line align-middle">
                        <td className="py-3 pr-4">
                          <span className="flex items-center gap-3">
                            <span aria-hidden className="h-4 w-4 shrink-0 border border-espresso/20" style={{ backgroundColor: r.colourHex }} />
                            <span>
                              <span className="text-espresso">{r.productName}</span>
                              <span className="text-muted"> · {r.colour}</span>
                              {(!r.active || !r.productActive) && <span className="ml-2 text-xs text-muted">(hidden)</span>}
                            </span>
                          </span>
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs text-muted">{r.sku}</td>
                        <td className="tabular py-3 pr-4 text-right text-espresso">{r.onHand}</td>
                        <td className="tabular py-3 pr-4 text-right text-muted">{r.reserved || "—"}</td>
                        <td className="tabular py-3 pr-4 text-right font-medium text-espresso">{r.available}</td>
                        <td className="py-3 pr-4">
                          <span className={`inline-block border px-2 py-0.5 text-xs ${BADGE[lv]}`}>{BADGE_TEXT[lv]}</span>
                        </td>
                        <td className="py-3 text-right whitespace-nowrap">
                          <RowLinks row={r} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <section aria-labelledby="alerts" className="grid gap-10 lg:grid-cols-2">
        <div>
          <h2 id="alerts" className="font-display text-2xl text-espresso">
            Recent alerts
          </h2>
          {(alerts.data?.length ?? 0) === 0 ? (
            <p className="mt-3 text-sm text-muted">No low-stock alerts yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
              {alerts.data!.map((a) => {
                const v = a.product_variants as unknown as { sku: string; colour_name: string; products: { name: string } | null } | null;
                return (
                  <li key={a.id} className="flex flex-wrap justify-between gap-2 py-3">
                    <span>
                      <span className={a.kind === "out" ? "text-danger" : "text-espresso"}>{a.kind === "out" ? "Sold out" : `Low: ${a.balance} left`}</span>
                      <span className="text-muted"> · {v?.products?.name} – {v?.colour_name}</span>
                    </span>
                    <span className="text-xs text-muted">
                      {formatDateTime(a.created_at)} · {a.sent_at ? "emailed" : a.error ? "email failed, will retry" : "email waiting"}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {isAdmin && (
          <div>
            <h2 className="font-display text-2xl text-espresso">Settings</h2>
            <p className={`${label} mt-3 normal-case tracking-normal text-muted`}>
              Alerts are emailed when a colour drops to this level. Staff adjustments above the limit need you.
            </p>
            <StockSettingsForm threshold={threshold} staffLimit={settings.staff_adjust_limit} />
          </div>
        )}
      </section>
    </div>
  );
}

function RowLinks({ row }: Readonly<{ row: StockRow }>) {
  const l = "text-sm text-forest underline decoration-gilt underline-offset-4";
  return (
    <span className="inline-flex flex-wrap gap-x-4 gap-y-1">
      <Link href={`/admin/inventory/receive?variant=${row.variantId}`} className={l}>
        Receive
      </Link>
      <Link href={`/admin/inventory/adjust?variant=${row.variantId}`} className={l}>
        Adjust
      </Link>
      <Link href={`/admin/inventory/movements?variant=${row.variantId}`} className={l}>
        History
      </Link>
    </span>
  );
}

function StockCard({ row: r, threshold }: Readonly<{ row: StockRow; threshold: number }>) {
  const lv = stockLevel(r.available, threshold);
  return (
    <li className="border border-line p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span aria-hidden className="mt-1 h-4 w-4 shrink-0 border border-espresso/20" style={{ backgroundColor: r.colourHex }} />
          <div>
            <p className="text-espresso">
              {r.productName} <span className="text-muted">· {r.colour}</span>
            </p>
            <p className="font-mono text-xs text-muted">
              {r.sku}
              {(!r.active || !r.productActive) && " · hidden"}
            </p>
          </div>
        </div>
        <span className={`shrink-0 border px-2 py-0.5 text-xs ${BADGE[lv]}`}>{BADGE_TEXT[lv]}</span>
      </div>
      <dl className="tabular mt-3 grid grid-cols-3 gap-2 text-center text-sm">
        <div className="bg-ivory-deep/60 py-2">
          <dt className="text-xs text-muted">On hand</dt>
          <dd className="text-espresso">{r.onHand}</dd>
        </div>
        <div className="bg-ivory-deep/60 py-2">
          <dt className="text-xs text-muted">Held</dt>
          <dd className="text-espresso">{r.reserved}</dd>
        </div>
        <div className="bg-ivory-deep/60 py-2">
          <dt className="text-xs text-muted">Available</dt>
          <dd className="font-medium text-espresso">{r.available}</dd>
        </div>
      </dl>
      <div className="mt-3">
        <RowLinks row={r} />
      </div>
    </li>
  );
}
