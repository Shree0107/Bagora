import Link from "next/link";
import { CartLink } from "./CartLink";
import { MobileMenu } from "./MobileMenu";
import { HeaderShell } from "./HeaderShell";
import { Logo } from "./Logo";
import { UserIcon } from "./Icons";
import { getCategories } from "@/lib/data/catalog";

const navLink =
  "plate-label text-sage transition-colors duration-300 hover:text-gilt-pale focus-visible:text-gilt-pale";

/**
 * The shop sign: a forest-painted fascia with VÉRANE in gilt signage capitals
 * between two gilt mouldings. Navigation is set into the fascia corners.
 * At rest the sign is at full scale; after scrolling it compresses (HeaderShell).
 */
export async function Header({ isLoggedIn, isAdmin }: Readonly<{ isLoggedIn: boolean; isAdmin: boolean }>) {
  const categories = await getCategories().catch(() => []);
  const shelves = categories.map((c) => ({ href: `/shop/${c.slug}`, label: c.name }));

  return (
    <HeaderShell>
      <a
        href="#main"
        className="plate-label sr-only z-50 bg-gilt px-4 py-3 text-forest-deep focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <div className="moulding h-[5px]" aria-hidden />
      <div className="mx-auto grid h-20 w-full max-w-7xl grid-cols-[1fr_auto_1fr] items-center px-3 transition-[height] duration-500 ease-[var(--ease-out-quint)] group-data-[compact]/sign:h-14 sm:px-6 lg:h-[104px] lg:px-10 lg:group-data-[compact]/sign:h-16">
        <div className="flex items-center gap-8">
          <MobileMenu
            shelves={shelves}
            links={[
              { href: "/shop", label: "All bags" },
              { href: "/our-story", label: "Our story" },
              { href: "/track-order", label: "Track an order" },
              { href: "/contact", label: "Contact & FAQ" },
              isLoggedIn ? { href: "/account", label: "My account" } : { href: "/login", label: "Sign in" },
              ...(isAdmin ? [{ href: "/admin", label: "Admin" }] : []),
            ]}
          />
          <nav aria-label="Shop" className="hidden items-center gap-7 lg:flex">
            <Link href="/shop" className={navLink}>
              Shop
            </Link>
            <Link href="/our-story" className={`${navLink} 2xl:hidden`}>
              Our story
            </Link>
            {shelves.map((s) => (
              <Link key={s.href} href={s.href} className={`${navLink} hidden 2xl:inline`}>
                {s.label}
              </Link>
            ))}
          </nav>
        </div>

        <Link href="/" aria-label="VÉRANE, home" className="px-2 text-gilt">
          <Logo className="origin-center text-[34px] transition-transform duration-500 ease-[var(--ease-out-quint)] group-data-[compact]/sign:scale-[0.68] sm:text-[40px] lg:text-[48px] lg:group-data-[compact]/sign:scale-[0.62]" />
        </Link>

        <div className="flex items-center justify-end gap-5 lg:gap-7">
          <Link href="/our-story" className={`${navLink} hidden 2xl:inline`}>
            Our story
          </Link>
          {isAdmin && (
            <Link href="/admin" className={`${navLink} hidden lg:inline`}>
              Admin
            </Link>
          )}
          <Link
            href={isLoggedIn ? "/account" : "/login"}
            aria-label={isLoggedIn ? "My account" : "Sign in"}
            className="hidden p-1 text-sage transition-colors hover:text-gilt-pale sm:block"
          >
            <UserIcon />
          </Link>
          <CartLink />
        </div>
      </div>
      <div className="moulding h-[5px]" aria-hidden />
    </HeaderShell>
  );
}
