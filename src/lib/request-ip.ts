import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";

/**
 * The visitor's IP for rate limiting. On Vercel, x-real-ip and
 * x-forwarded-for are set by the platform (a client cannot spoof them).
 */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-real-ip") ?? h.get("x-forwarded-for") ?? "local").split(",")[0].trim().slice(0, 64);
}

/** A rate-limit key that never stores the raw value (e.g. an email) in the database. */
export function hashedKey(prefix: string, value: string): string {
  return `${prefix}:${createHash("sha256").update(value.trim().toLowerCase()).digest("hex").slice(0, 32)}`;
}
