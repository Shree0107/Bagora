import type { Metadata } from "next";
import Link from "next/link";
import { container } from "@/components/ui/styles";
import { requireStaff } from "@/lib/auth";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin · YALUNE" }, robots: { index: false } };

const links = [
  { href: "/admin", label: "Overview", staff: true },
  { href: "/admin/inventory", label: "Inventory", staff: true },
  { href: "/admin/orders", label: "Orders", staff: true },
  { href: "/admin/products", label: "Products", staff: false },
  { href: "/admin/reviews", label: "Reviews", staff: false },
  { href: "/admin/messages", label: "Messages & newsletter", staff: false },
];

/**
 * Every page under /admin needs the shop team (admin or staff); everyone else
 * gets a 404. Admin-only pages call requireAdmin() themselves, and the
 * database enforces the same split.
 */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const { isAdmin } = await requireStaff();
  const visible = links.filter((l) => isAdmin || l.staff);

  return (
    <div className={`${container} py-10`}>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-sand pb-4">
        <p className="text-xs font-medium uppercase tracking-[0.25em] text-cognac">{isAdmin ? "Admin" : "Staff"}</p>
        <nav aria-label="Admin" className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {visible.map((l) => (
            <Link key={l.href} href={l.href} className="text-saddle hover:text-cognac">
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="pt-10">{children}</div>
    </div>
  );
}
