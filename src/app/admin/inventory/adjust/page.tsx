import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { getStockRows, getStoreSettings, toPicker } from "@/lib/data/inventory";
import { AdjustForm } from "@/components/admin/inventory/StockForms";

export const metadata: Metadata = { title: "Adjust & count" };

export default async function AdjustStockPage({ searchParams }: PageProps<"/admin/inventory/adjust">) {
  const { isAdmin } = await requireStaff();
  const { variant } = await searchParams;
  const [rows, settings] = await Promise.all([getStockRows(), getStoreSettings()]);

  return (
    <div className="max-w-2xl">
      <h1 className="font-display text-4xl text-espresso">Adjust &amp; count</h1>
      <p className="mt-2 mb-8 text-sm text-muted">
        Once a week, count each colour on the shelf and enter the number: any difference is recorded with the reason,
        your name and the time. Use Add / remove for one-off corrections, and Damaged for pieces spoiled in storage.
        Sales, cancellations and returns are recorded automatically; don&apos;t adjust for them.
      </p>
      <AdjustForm
        models={toPicker(rows)}
        defaultVariantId={typeof variant === "string" ? variant : null}
        staffLimit={settings.staff_adjust_limit}
        isAdmin={isAdmin}
      />
    </div>
  );
}
