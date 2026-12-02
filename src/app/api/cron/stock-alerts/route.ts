import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { cronSecret } from "@/lib/env";
import { flushStockAlerts } from "@/lib/stock-alerts";

/**
 * Daily safety net (vercel.json → crons): releases checkout holds that
 * outlived their 15 minutes (pg_cron normally does this every minute) and
 * sends any low-stock emails still waiting. Protected by CRON_SECRET.
 */
export async function GET(request: Request) {
  const secret = cronSecret();
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret ?? ""}`);
  if (!secret || secret.length < 16 || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return new NextResponse("Not found", { status: 404 });
  }
  const { data: released, error } = await createAdminClient().rpc("release_expired_reservations");
  const alerts = await flushStockAlerts();
  return NextResponse.json({ released: released ?? 0, releaseError: error?.message ?? null, alerts });
}
