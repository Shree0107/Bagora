import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { InventoryNav } from "@/components/admin/inventory/InventoryNav";

export const metadata: Metadata = { title: { default: "Inventory", template: "%s · Inventory · Admin · YALUNE" } };

/** Stock screens: admin and staff. */
export default async function InventoryLayout({ children }: LayoutProps<"/admin/inventory">) {
  await requireStaff();
  return (
    <div>
      <InventoryNav />
      <div className="pt-8">{children}</div>
    </div>
  );
}
