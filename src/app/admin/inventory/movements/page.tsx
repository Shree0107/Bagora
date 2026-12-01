import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getStockRows, getTeam } from "@/lib/data/inventory";
import { MOVEMENT_LABELS, MOVEMENT_TYPES, dayBounds, filtersToQuery, parseMovementFilters } from "@/lib/inventory";
import { formatDateTime, orderNumber } from "@/lib/format";
import { button, input, label } from "@/components/ui/styles";

export const metadata: Metadata = { title: "Stock history" };

const PAGE = 50;

export default async function MovementsPage({ searchParams }: PageProps<"/admin/inventory/movements">) {
  const { isAdmin } = await requireStaff();
  const f = parseMovementFilters(await searchParams);
  const supabase = await createClient();

  let query = supabase
    .from("inventory_movements")
    .select(
      "id, quantity, type, balance_after, reference, reason, order_id, created_at, product_variants(sku, colour_name, products(name)), profiles(full_name, email)",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range((f.page - 1) * PAGE, f.page * PAGE - 1);
  if (f.variant) query = query.eq("variant_id", f.variant);
  if (f.type) query = query.eq("type", f.type);
  if (f.user) query = query.eq("created_by", f.user);
  const b = dayBounds(f);
  if (b.gte) query = query.gte("created_at", b.gte);
  if (b.lt) query = query.lt("created_at", b.lt);

  const [{ data: moves, count, error }, rows, team] = await Promise.all([query, getStockRows(), getTeam()]);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const filtered = Boolean(f.variant || f.type || f.user || f.from || f.to);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl text-espresso">Stock history</h1>
          <p className="mt-1 text-sm text-muted">
            Every change to stock, newest first. Entries can&apos;t be edited or deleted.
          </p>
        </div>
        {isAdmin && (
          <a href={`/api/admin/inventory/movements${filtersToQuery({ ...f, page: 1 })}`} className={`${button.secondary} ${button.small}`} download>
            Export CSV
          </a>
        )}
      </div>

      <form className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_auto_auto_auto]">
        <div>
          <label htmlFor="variant" className={label}>
            Bag · colour
          </label>
          <select id="variant" name="variant" defaultValue={f.variant ?? ""} className={input}>
            <option value="">All</option>
            {rows.map((r) => (
              <option key={r.variantId} value={r.variantId}>
                {r.productName} – {r.colour} ({r.sku})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="type" className={label}>
            Type
          </label>
          <select id="type" name="type" defaultValue={f.type ?? ""} className={input}>
            <option value="">All</option>
            {MOVEMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {MOVEMENT_LABELS[t]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="user" className={label}>
            By
          </label>
          <select id="user" name="user" defaultValue={f.user ?? ""} className={input}>
            <option value="">Anyone</option>
            {team.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="from" className={label}>
            From
          </label>
          <input id="from" name="from" type="date" defaultValue={f.from ?? ""} className={input} />
        </div>
        <div>
          <label htmlFor="to" className={label}>
            To
          </label>
          <input id="to" name="to" type="date" defaultValue={f.to ?? ""} className={input} />
        </div>
        <div className="flex items-end gap-2">
          <button type="submit" className={`${button.primary} ${button.small}`}>
            Filter
          </button>
          {filtered && (
            <Link href="/admin/inventory/movements" className="py-2 text-sm text-forest underline underline-offset-4">
              Clear
            </Link>
          )}
        </div>
      </form>

      {error && <p className="mt-6 text-sm text-danger">{error.message}</p>}
      <p className="mt-6 text-sm text-muted tabular">{count ?? 0} entries</p>

      {(moves?.length ?? 0) === 0 ? (
        <p className="mt-4 text-muted">No stock changes match these filters.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {moves!.map((m) => {
            const v = m.product_variants as unknown as { sku: string; colour_name: string; products: { name: string } | null } | null;
            const by = m.profiles as unknown as { full_name: string | null; email: string } | null;
            const positive = m.quantity > 0;
            return (
              <li key={m.id} className="grid gap-x-6 gap-y-1 py-3 text-sm sm:grid-cols-[5rem_1fr_auto]">
                <span className={`tabular text-base ${positive ? "text-success" : "text-danger"}`}>
                  {positive ? "+" : "−"}
                  {Math.abs(m.quantity)}
                </span>
                <span>
                  <span className="text-espresso">{MOVEMENT_LABELS[m.type]}</span>
                  <span className="text-muted">
                    {" "}
                    · {v?.products?.name} – {v?.colour_name} <span className="font-mono text-xs">{v?.sku}</span>
                  </span>
                  {(m.reference || m.reason || m.order_id) && (
                    <span className="block text-xs text-muted">
                      {m.order_id && (
                        <Link href={`/admin/orders/${m.order_id}`} className="underline underline-offset-4">
                          {orderNumber(m.order_id)}
                        </Link>
                      )}
                      {m.order_id && (m.reference || m.reason) && " · "}
                      {[m.order_id ? null : m.reference, m.reason].filter(Boolean).join(" · ")}
                    </span>
                  )}
                </span>
                <span className="text-xs text-muted sm:text-right">
                  <span className="tabular text-espresso">→ {m.balance_after}</span>
                  <span className="block">
                    {formatDateTime(m.created_at)} · {by ? by.full_name || by.email : "System"}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between text-sm">
          {f.page > 1 ? (
            <Link href={`/admin/inventory/movements${filtersToQuery({ ...f, page: f.page - 1 })}`} className="text-forest underline underline-offset-4">
              Newer
            </Link>
          ) : (
            <span />
          )}
          <span className="tabular text-muted">
            Page {f.page} of {pages}
          </span>
          {f.page < pages ? (
            <Link href={`/admin/inventory/movements${filtersToQuery({ ...f, page: f.page + 1 })}`} className="text-forest underline underline-offset-4">
              Older
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
