import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/types/database";
export { safeNextPath } from "@/lib/safe-path";

/** The verified current user (or null). Cached for the duration of one request. */
export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
});

/** The current user's profile row (or null when logged out). */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  return data;
});

/** Use at the top of pages / actions that need a logged-in user. */
export async function requireUser(next = "/account") {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

/**
 * Use at the top of every admin page AND admin Server Action.
 * Non-admins get a 404 so the admin area isn't advertised.
 */
export async function requireAdmin() {
  // Logged-out visitors get the same 404 as everyone else: the admin area is never advertised.
  const user = await getCurrentUser();
  if (!user) notFound();
  const profile = await getCurrentProfile();
  if (profile?.role !== "admin") notFound();
  return { user, profile };
}

/**
 * The shop team: admin OR staff. Use for stock, returns and order views.
 * Staff never reach price, product, settings or export screens (requireAdmin),
 * and the database enforces the same split with RLS.
 */
export async function requireStaff() {
  const user = await getCurrentUser();
  if (!user) notFound();
  const profile = await getCurrentProfile();
  if (profile?.role !== "admin" && profile?.role !== "staff") notFound();
  return { user, profile, isAdmin: profile.role === "admin" };
}

