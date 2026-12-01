import { randomUUID } from "node:crypto";
import pg from "pg";

/**
 * Integration-test helpers. They talk to the LOCAL Supabase Postgres (Docker),
 * rebuilt from supabase/*.sql by `npm run test:db:setup`.
 */
export const DB_URL = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(DB_URL)) throw new Error("Integration tests only run against a local database.");

export const pool = new pg.Pool({ connectionString: DB_URL, max: 8 });
export type Db = pg.PoolClient;

type Role = "customer" | "staff" | "admin";

/** A real auth user + profile with the given role. */
export async function createUser(role: Role = "customer"): Promise<string> {
  const id = randomUUID();
  await pool.query(
    `insert into auth.users (id, email, aud, role, raw_user_meta_data)
     values ($1, $2, 'authenticated', 'authenticated', jsonb_build_object('full_name', $3::text))`,
    [id, `${role}-${id.slice(0, 8)}@test.local`, `Test ${role}`],
  );
  if (role !== "customer") await pool.query("update public.profiles set role = $2 where id = $1", [id, role]);
  return id;
}

export type Fixture = { productId: string; variantId: string };

/** A product with one colour holding `stock` pieces (received through the ledger). */
export async function createVariant(stock: number, priceInr = 4000): Promise<Fixture> {
  const tag = randomUUID().slice(0, 8);
  const { rows: cat } = await pool.query("select id from public.categories order by created_at limit 1");
  const { rows: p } = await pool.query(
    `insert into public.products (name, slug, description, price_inr_paise, category_id, is_active)
     values ($1, $2, 'Test bag', $3, $4, true) returning id`,
    [`The Test ${tag}`, `test-${tag}`, priceInr * 100, cat[0]?.id ?? null],
  );
  const { rows: v } = await pool.query(
    `insert into public.product_variants (product_id, colour_name, colour_hex, colour_family)
     values ($1, 'Noir', '#111111', 'black') returning id`,
    [p[0].id],
  );
  if (stock > 0) {
    await pool.query("select public.record_inventory_movement($1, $2, 'purchase_receipt', 'TEST')", [v[0].id, stock]);
  }
  return { productId: p[0].id, variantId: v[0].id };
}

/** A pending order (COD or Razorpay) with one line per entry. */
export async function createOrder(
  userId: string | null,
  provider: "cod" | "razorpay",
  lines: { fx: Fixture; qty: number }[],
  db: pg.Pool | Db = pool,
): Promise<string> {
  const subtotal = lines.reduce((s, l) => s + l.qty * 400000, 0);
  const { rows } = await db.query(
    `insert into public.orders (user_id, email, subtotal_cents, total_cents, payment_provider, currency, market)
     values ($1, 'buyer@test.local', $2, $2, $3, 'inr', 'in') returning id`,
    [userId, subtotal, provider],
  );
  for (const l of lines) {
    await db.query(
      `insert into public.order_items (order_id, product_id, variant_id, product_name, colour_name, unit_price_cents, quantity)
       values ($1, $2, $3, 'Test bag', 'Noir', 400000, $4)`,
      [rows[0].id, l.fx.productId, l.fx.variantId, l.qty],
    );
  }
  return rows[0].id;
}

/** Run fn inside a transaction that is always rolled back (unless commit). */
export async function tx<T>(fn: (c: Db) => Promise<T>, commit = false): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("begin");
    const out = await fn(c);
    await c.query(commit ? "commit" : "rollback");
    return out;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/** Act as a signed-in user (RLS + auth.uid()), or anon with null, for the rest of the transaction. */
export async function actAs(c: Db, userId: string | null) {
  const claims = userId ? { sub: userId, role: "authenticated" } : { role: "anon" };
  await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
  await c.query(userId ? "set local role authenticated" : "set local role anon");
}

/** Back to the superuser inside the same transaction. */
export async function actAsOwner(c: Db) {
  await c.query("reset role");
}

/** Expect a statement to fail; the transaction stays usable. Returns the error message. */
export async function failure(c: Db, sql: string, params: unknown[] = []): Promise<string> {
  await c.query("savepoint expect_failure");
  try {
    await c.query(sql, params);
  } catch (e) {
    await c.query("rollback to savepoint expect_failure");
    return (e as Error).message;
  }
  await c.query("release savepoint expect_failure");
  throw new Error(`Expected failure but succeeded: ${sql}`);
}

export async function one<T = Record<string, unknown>>(c: Db | pg.Pool, sql: string, params: unknown[] = []): Promise<T> {
  const { rows } = await c.query(sql, params);
  return rows[0] as T;
}

export async function stockOf(c: Db | pg.Pool, variantId: string) {
  return one<{ on_hand: number; reserved: number }>(
    c,
    "select stock_on_hand as on_hand, reserved_quantity as reserved from public.product_variants where id = $1",
    [variantId],
  );
}

export async function movementsOf(c: Db | pg.Pool, variantId: string) {
  const { rows } = await c.query(
    "select type::text, quantity, balance_after, reference, reason, order_id, created_by from public.inventory_movements where variant_id = $1 order by id",
    [variantId],
  );
  return rows as { type: string; quantity: number; balance_after: number; reference: string | null; reason: string | null; order_id: string | null; created_by: string | null }[];
}
