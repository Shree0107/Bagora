import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";

/** Routes that need a logged-in user (logged-out visitors go to /login). */
const PROTECTED_PREFIXES = ["/account", "/checkout"];

/**
 * The admin area. Anyone who is not admin/staff (logged in or not) gets a
 * plain 404, exactly like a page that does not exist, so it is never
 * advertised. Pages and Server Actions check the role again, and the
 * database enforces it with RLS.
 */
const HIDDEN_PREFIXES = ["/admin", "/api/admin"];

function isUnder(pathname: string, prefixes: string[]) {
  let path = pathname;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    // keep the raw path
  }
  path = path.toLowerCase();
  return prefixes.some((p) => path === p || path.startsWith(`${p}/`));
}

/**
 * Runs on every page request (see src/proxy.ts):
 *  1. refreshes the Supabase auth session cookie if it expired
 *  2. hides the admin area from everyone but the shop team
 *  3. sends logged-out visitors away from protected pages
 */
export async function updateSession(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    // Not configured yet: let the page render and show the setup error.
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  // Do not run code between createServerClient and getClaims().
  const { data } = await supabase.auth.getClaims();
  const isLoggedIn = Boolean(data?.claims?.sub);

  const { pathname, search } = request.nextUrl;

  if (isUnder(pathname, HIDDEN_PREFIXES)) {
    let team = false;
    if (isLoggedIn) {
      // RLS lets a user read only their own profile.
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data!.claims!.sub as string)
        .maybeSingle();
      team = profile?.role === "admin" || profile?.role === "staff";
    }
    if (!team) {
      const hidden = pathname.toLowerCase().startsWith("/api/")
        ? new NextResponse("Not found", { status: 404 })
        : NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
      response.cookies.getAll().forEach((c) => hidden.cookies.set(c));
      hidden.headers.set("X-Robots-Tag", "noindex, nofollow");
      return hidden;
    }
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }

  if (!isLoggedIn && PROTECTED_PREFIXES.some((p) => pathname.startsWith(p))) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(loginUrl);
  }

  return response;
}
