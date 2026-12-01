"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/admin/inventory", label: "Stock" },
  { href: "/admin/inventory/receive", label: "Receive" },
  { href: "/admin/inventory/adjust", label: "Adjust & count" },
  { href: "/admin/inventory/returns", label: "Returns" },
  { href: "/admin/inventory/movements", label: "History" },
];

/** Inventory sub-navigation; scrolls sideways on a phone instead of wrapping. */
export function InventoryNav() {
  const path = usePathname();
  return (
    <nav aria-label="Inventory" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1 border-b border-line">
        {LINKS.map((l) => {
          const active = l.href === "/admin/inventory" ? path === l.href : path.startsWith(l.href);
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`-mb-px flex min-h-11 items-center border-b-2 px-3 text-sm transition-colors ${
                  active ? "border-forest text-espresso" : "border-transparent text-muted hover:text-espresso"
                }`}
              >
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
