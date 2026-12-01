import "server-only";
import * as Sentry from "@sentry/nextjs";
import { createAdminClient } from "@/lib/supabase/admin";
import { alertEmailSettings, siteUrl } from "@/lib/env";
import { STORE_NAME } from "@/lib/config";

/**
 * Sends queued low-stock / out-of-stock alerts (stock_alerts, filled by the
 * database whenever a colour drops to the threshold or to zero) by email
 * through Resend. Called right after anything that moves stock, and by the
 * daily cron as a safety net. Safe to call often: each alert is claimed
 * before sending, so two calls never send the same alert twice.
 *
 * WhatsApp later: alerts carry a `channel`; add a sender for 'whatsapp'.
 */
export async function flushStockAlerts(): Promise<{ sent: number; skipped?: string }> {
  const settings = alertEmailSettings();
  if (!settings) return { sent: 0, skipped: "RESEND_API_KEY / ADMIN_ALERT_EMAIL not set" };

  const admin = createAdminClient();
  const claimedAt = new Date().toISOString();

  // Claim up to 50 unsent email alerts.
  const { data: pending } = await admin
    .from("stock_alerts")
    .select("id")
    .is("sent_at", null)
    .eq("channel", "email")
    .order("created_at")
    .limit(50);
  if (!pending?.length) return { sent: 0 };

  const { data: claimed } = await admin
    .from("stock_alerts")
    .update({ sent_at: claimedAt, error: null })
    .in(
      "id",
      pending.map((a) => a.id),
    )
    .is("sent_at", null)
    .select(
      "id, kind, balance, threshold, created_at, product_variants(sku, colour_name, available, products(name))",
    );
  if (!claimed?.length) return { sent: 0 };

  const rows = claimed.map((a) => {
    const v = a.product_variants as unknown as {
      sku: string;
      colour_name: string;
      available: number;
      products: { name: string } | null;
    } | null;
    return {
      kind: a.kind,
      label: `${v?.products?.name ?? "Bag"} – ${v?.colour_name ?? "?"}`,
      sku: v?.sku ?? "",
      balance: a.balance,
      now: v?.available ?? a.balance,
      threshold: a.threshold,
    };
  });

  const out = rows.filter((r) => r.kind === "out").length;
  const subject =
    out > 0
      ? `${STORE_NAME}: ${out} colour${out > 1 ? "s" : ""} sold out${rows.length > out ? `, ${rows.length - out} running low` : ""}`
      : `${STORE_NAME}: ${rows.length} colour${rows.length > 1 ? "s" : ""} running low`;
  const link = `${siteUrl()}/admin/inventory?level=low`;
  const text = [
    "Stock alert",
    "",
    ...rows.map((r) => `${r.kind === "out" ? "SOLD OUT" : "Low"}  ${r.label} (${r.sku}): ${r.now} available (alert at ${r.threshold})`),
    "",
    `Receive stock: ${siteUrl()}/admin/inventory/receive`,
    `Stock dashboard: ${link}`,
  ].join("\n");
  const html = `<div style="font-family:Georgia,serif;color:#2b1d14">
<h2 style="font-weight:normal">Stock alert</h2>
<table cellpadding="6" style="border-collapse:collapse;font-family:sans-serif;font-size:14px">
<tr style="text-align:left;border-bottom:1px solid #ddd"><th>Bag – colour</th><th>SKU</th><th>Available</th><th></th></tr>
${rows
  .map(
    (r) =>
      `<tr style="border-bottom:1px solid #eee"><td>${esc(r.label)}</td><td>${esc(r.sku)}</td><td>${r.now}</td><td style="color:${r.kind === "out" ? "#9b1c1c" : "#8a5a00"}">${r.kind === "out" ? "Sold out" : `Low (≤ ${r.threshold})`}</td></tr>`,
  )
  .join("\n")}
</table>
<p style="font-family:sans-serif;font-size:14px"><a href="${esc(`${siteUrl()}/admin/inventory/receive`)}">Receive stock</a> · <a href="${esc(link)}">Stock dashboard</a></p>
</div>`;

  const ids = claimed.map((a) => a.id);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${settings.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: settings.from, to: settings.to, subject, text, html }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return { sent: ids.length };
  } catch (err) {
    // Release the claim so the next call retries.
    const message = err instanceof Error ? err.message : "send failed";
    await admin.from("stock_alerts").update({ sent_at: null, error: message.slice(0, 500) }).in("id", ids);
    Sentry.captureException(err, { tags: { area: "stock-alerts" } });
    return { sent: 0, skipped: message };
  }
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
