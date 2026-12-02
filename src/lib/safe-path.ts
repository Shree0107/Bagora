/**
 * Only allow redirects to paths on this site (prevents open redirects).
 *
 * Accepts "/account" or "/checkout?step=2". Rejects anything a browser could
 * read as another site: "//evil.com", "/\evil.com" (browsers treat "\" as "/"),
 * absolute URLs, control characters, and anything that resolves off-origin.
 * Pure function: safe on server and client.
 */
export function safeNextPath(next: unknown, fallback = "/account"): string {
  if (typeof next !== "string" || next.length === 0 || next.length > 512) return fallback;
  if (!next.startsWith("/") || next.startsWith("//")) return fallback;
  // Backslashes, control characters and whitespace can all turn a path into a host.
  if (/[\\\u0000-\u001f\u007f\s]/.test(next)) return fallback;
  try {
    const base = "https://yalune.invalid";
    const url = new URL(next, base);
    if (url.origin !== base) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
