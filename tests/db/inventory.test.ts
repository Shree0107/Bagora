import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  actAs,
  actAsOwner,
  createOrder,
  createUser,
  createVariant,
  failure,
  movementsOf,
  one,
  pool,
  stockOf,
  tx,
} from "./helpers";

let customer: string;
let staff: string;
let admin: string;

beforeAll(async () => {
  customer = await createUser("customer");
  staff = await createUser("staff");
  admin = await createUser("admin");
});
afterAll(async () => {
  await pool.end();
});

describe("sales", () => {
  it("a COD order takes stock once and writes one sale movement", async () => {
    const fx = await createVariant(5);
    await tx(async (c) => {
      const order = await createOrder(customer, "cod", [{ fx, qty: 2 }], c);
      expect((await one(c, "select public.place_cod_order($1) as ok", [order])).ok).toBe(true);
      expect(await stockOf(c, fx.variantId)).toEqual({ on_hand: 3, reserved: 0 });
      expect((await one(c, "select status::text from public.orders where id = $1", [order])).status).toBe("confirmed");

      // Placing it again changes nothing.
      expect((await one(c, "select public.place_cod_order($1) as ok", [order])).ok).toBe(false);
      const sales = (await movementsOf(c, fx.variantId)).filter((m) => m.type === "sale");
      expect(sales).toHaveLength(1);
      expect(sales[0]).toMatchObject({ quantity: -2, balance_after: 3, order_id: order });
    });
  });

  it("refuses a COD order that would oversell, with a clear message", async () => {
    const fx = await createVariant(1);
    await tx(async (c) => {
      const order = await createOrder(customer, "cod", [{ fx, qty: 2 }], c);
      const msg = await failure(c, "select public.place_cod_order($1)", [order]);
      expect(msg).toMatch(/^insufficient_stock: The Test \w+ – Noir$/);
      expect(await stockOf(c, fx.variantId)).toEqual({ on_hand: 1, reserved: 0 });
      expect((await one(c, "select status::text from public.orders where id = $1", [order])).status).toBe("pending");
    });
  });

  it("an online order reserves, then becomes exactly one sale when paid (duplicate webhooks are no-ops)", async () => {
    const fx = await createVariant(4);
    await tx(async (c) => {
      const order = await createOrder(customer, "razorpay", [{ fx, qty: 3 }], c);
      await c.query("select public.reserve_order_stock($1)", [order]);
      expect(await stockOf(c, fx.variantId)).toEqual({ on_hand: 4, reserved: 3 });

      const pay = "select public.confirm_order_payment($1, 'razorpay', 1200000, 'inr', 'pay_1', 'upi') as ok";
      expect((await one(c, pay, [order])).ok).toBe(true);
      expect((await one(c, pay, [order])).ok).toBe(false);

      expect(await stockOf(c, fx.variantId)).toEqual({ on_hand: 1, reserved: 0 });
      expect((await movementsOf(c, fx.variantId)).filter((m) => m.type === "sale")).toHaveLength(1);
      expect((await one(c, "select status from public.stock_reservations where order_id = $1", [order])).status).toBe("consumed");
    });
  });

  it("a reservation holds stock against other shoppers", async () => {
    const fx = await createVariant(2);
    await tx(async (c) => {
      const a = await createOrder(customer, "razorpay", [{ fx, qty: 2 }], c);
      const b = await createOrder(customer, "razorpay", [{ fx, qty: 1 }], c);
      const cod = await createOrder(customer, "cod", [{ fx, qty: 1 }], c);
      await c.query("select public.reserve_order_stock($1)", [a]);
      expect(await failure(c, "select public.reserve_order_stock($1)", [b])).toMatch(/insufficient_stock/);
      expect(await failure(c, "select public.place_cod_order($1)", [cod])).toMatch(/insufficient_stock/);
    });
  });

  it("a late payment after the hold expired and the piece sold elsewhere is kept, flagged as a stock conflict", async () => {
    const fx = await createVariant(1);
    await tx(async (c) => {
      const online = await createOrder(customer, "razorpay", [{ fx, qty: 1 }], c);
      await c.query("select public.reserve_order_stock($1)", [online]);
      await c.query("update public.stock_reservations set expires_at = now() - interval '1 minute' where order_id = $1", [online]);
      const cod = await createOrder(customer, "cod", [{ fx, qty: 1 }], c);
      await c.query("select public.place_cod_order($1)", [cod]); // releases the expired hold, sells the piece

      await c.query("select public.confirm_order_payment($1, 'razorpay', 400000, 'inr', 'pay_2', 'card')", [online]);
      const o = await one(c, "select status::text, stock_conflict from public.orders where id = $1", [online]);
      expect(o).toEqual({ status: "paid", stock_conflict: true });
      expect(await stockOf(c, fx.variantId)).toEqual({ on_hand: 0, reserved: 0 });
    });
  });
});

describe("reservations", () => {
  it("expired holds are released and the stock is on sale again", async () => {
    const fx = await createVariant(1);
    await tx(async (c) => {
      const a = await createOrder(customer, "razorpay", [{ fx, qty: 1 }], c);
      const b = await createOrder(customer, "razorpay", [{ fx, qty: 1 }], c);
      await c.query("select public.reserve_order_stock($1)", [a]);
      await c.query("update public.stock_reservations set expires_at = now() - interval '1 second' where order_id = $1", [a]);

      expect((await one(c, "select public.release_expired_reservations() as n")).n).toBeGreaterThanOrEqual(1);
      expect(await stockOf(c, fx.variantId)).toEqual({ on_hand: 1, reserved: 0 });
      expect((await one(c, "select status from public.stock_reservations where order_id = $1", [a])).status).toBe("released");
      await c.query("select public.reserve_order_stock($1)", [b]);
      expect(await stockOf(c, fx.variantId)).toEqual({ on_hand: 1, reserved: 1 });
    });
  });

  it("a hold lasts 15 minutes and a retried checkout extends it instead of double-reserving", async () => {
    const fx = await createVariant(3);
    await tx(async (c) => {
      const a = await createOrder(customer, "razorpay", [{ fx, qty: 2 }], c);
      const { mins } = await one<{ mins: number }>(
        c,
        "select round(extract(epoch from (public.reserve_order_stock($1) - now())) / 60) as mins",
        [a],
      );
      expect(Number(mins)).toBe(15);
      await c.query("select public.reserve_order_stock($1)", [a]);
      expect(await stockOf(c, fx.variantId)).toEqual({ on_hand: 3, reserved: 2 });
    });
  });

  it("a failed payment releases the hold", async () => {
    const fx = await createVariant(2);
    await tx(async (c) => {
      const a = await createOrder(customer, "razorpay", [{ fx, qty: 2 }], c);
      await c.query("select public.reserve_order_stock($1)", [a]);
      expect((await one(c, "select public.release_order_reservations($1) as n", [a])).n).toBe(1);
      expect(await stockOf(c, fx.variantId)).toEqual({ on_hand: 2, reserved: 0 });
      expect(await movementsOf(c, fx.variantId)).toHaveLength(1); // only the opening receipt
    });
  });

  it("cancelling an unpaid online order releases its hold", async () => {
    const fx = await createVariant(2);
    await tx(async (c) => {
      const a = await createOrder(customer, "razorpay", [{ fx, qty: 1 }], c);
      await c.query("select public.reserve_order_stock($1)", [a]);
      await c.query("update public.orders set status = 'cancelled' where id = $1", [a]);
      expect(await stockOf(c, fx.variantId)).toEqual({ on_hand: 2, reserved: 0 });
    });
  });
});

describe("overselling under concurrency", () => {
  it("two COD orders racing for the last piece: exactly one wins", async () => {
    const fx = await createVariant(1);
    const a = await createOrder(customer, "cod", [{ fx, qty: 1 }]);
    const b = await createOrder(customer, "cod", [{ fx, qty: 1 }]);
    const results = await Promise.allSettled([
      tx((c) => c.query("select public.place_cod_order($1)", [a]), true),
      tx((c) => c.query("select public.place_cod_order($1)", [b]), true),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const lost = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(String(lost.reason.message)).toMatch(/insufficient_stock/);
    expect(await stockOf(pool, fx.variantId)).toEqual({ on_hand: 0, reserved: 0 });
    expect((await movementsOf(pool, fx.variantId)).filter((m) => m.type === "sale")).toHaveLength(1);
  });

  it("ten online checkouts racing for three pieces: exactly three holds", async () => {
    const fx = await createVariant(3);
    const orders = await Promise.all(Array.from({ length: 10 }, () => createOrder(customer, "razorpay", [{ fx, qty: 1 }])));
    const results = await Promise.allSettled(
      orders.map((o) => tx((c) => c.query("select public.reserve_order_stock($1)", [o]), true)),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    expect(await stockOf(pool, fx.variantId)).toEqual({ on_hand: 3, reserved: 3 });
  });
});

describe("cancellation", () => {
  it("cancelling before shipping puts the stock back exactly once", async () => {
    const fx = await createVariant(5);
    await tx(async (c) => {
      const order = await createOrder(customer, "cod", [{ fx, qty: 2 }], c);
      await c.query("select public.place_cod_order($1)", [order]);
      await c.query("update public.orders set status = 'cancelled' where id = $1", [order]);
      expect((await stockOf(c, fx.variantId)).on_hand).toBe(5);

      // Re-opening and cancelling again must not restock twice.
      await c.query("update public.orders set status = 'confirmed' where id = $1", [order]);
      await c.query("update public.orders set status = 'cancelled' where id = $1", [order]);
      expect((await stockOf(c, fx.variantId)).on_hand).toBe(5);
      const types = (await movementsOf(c, fx.variantId)).map((m) => `${m.type}:${m.quantity}`);
      expect(types).toEqual(["purchase_receipt:5", "sale:-2", "cancellation:2"]);
    });
  });

  it("a paid online order cancelled before shipping is restocked", async () => {
    const fx = await createVariant(2);
    await tx(async (c) => {
      const order = await createOrder(customer, "razorpay", [{ fx, qty: 1 }], c);
      await c.query("select public.reserve_order_stock($1)", [order]);
      await c.query("select public.confirm_order_payment($1, 'razorpay', 400000, 'inr', 'pay_3', 'upi')", [order]);
      await c.query("update public.orders set status = 'cancelled' where id = $1", [order]);
      expect(await stockOf(c, fx.variantId)).toEqual({ on_hand: 2, reserved: 0 });
    });
  });

  it("cancelling after shipping does not restock (the parcel comes back as a return)", async () => {
    const fx = await createVariant(3);
    await tx(async (c) => {
      const order = await createOrder(customer, "cod", [{ fx, qty: 1 }], c);
      await c.query("select public.place_cod_order($1)", [order]);
      await c.query("update public.orders set status = 'shipped' where id = $1", [order]);
      await c.query("update public.orders set status = 'cancelled' where id = $1", [order]);
      expect((await stockOf(c, fx.variantId)).on_hand).toBe(2);
    });
  });

  it("a delivered order cannot be cancelled", async () => {
    const fx = await createVariant(3);
    await tx(async (c) => {
      const order = await createOrder(customer, "cod", [{ fx, qty: 1 }], c);
      await c.query("select public.place_cod_order($1)", [order]);
      await c.query("update public.orders set status = 'shipped' where id = $1", [order]);
      await c.query("update public.orders set status = 'delivered' where id = $1", [order]);
      expect(await failure(c, "update public.orders set status = 'cancelled' where id = $1", [order])).toMatch(/Record a return/);
    });
  });
});

describe("returns", () => {
  async function deliveredOrder(c: Parameters<Parameters<typeof tx>[0]>[0], qty: number) {
    const fx = await createVariant(5);
    const order = await createOrder(customer, "cod", [{ fx, qty }], c);
    await c.query("select public.place_cod_order($1)", [order]);
    await c.query("update public.orders set status = 'shipped' where id = $1", [order]);
    await c.query("update public.orders set status = 'delivered' where id = $1", [order]);
    const { id: itemId } = await one<{ id: string }>(c, "select id from public.order_items where order_id = $1", [order]);
    return { fx, order, itemId };
  }

  it("Restock puts the piece back on sale; Damaged does not", async () => {
    await tx(async (c) => {
      const { fx, itemId } = await deliveredOrder(c, 2);
      expect((await stockOf(c, fx.variantId)).on_hand).toBe(3);

      await actAs(c, staff);
      const r1 = (await one<{ id: string }>(c, "select public.create_return($1, 1, 'Changed mind') as id", [itemId])).id;
      const r2 = (await one<{ id: string }>(c, "select public.create_return($1, 1, 'Scuffed') as id", [itemId])).id;
      expect(await failure(c, "select public.create_return($1, 1)", [itemId])).toMatch(/return_exceeds_sold/);

      expect((await one(c, "select public.process_return($1, 'restock') as s", [r1])).s).toBe("restocked");
      expect((await one(c, "select public.process_return($1, 'damaged', 'Torn strap') as s", [r2])).s).toBe("damaged");
      expect(await failure(c, "select public.process_return($1, 'restock')", [r1])).toMatch(/already processed/);

      await actAsOwner(c);
      expect((await stockOf(c, fx.variantId)).on_hand).toBe(4);
      const last = (await movementsOf(c, fx.variantId)).at(-1)!;
      expect(last).toMatchObject({ type: "return_restock", quantity: 1, created_by: staff });
    });
  });

  it("customers cannot record or process returns", async () => {
    await tx(async (c) => {
      const { itemId } = await deliveredOrder(c, 1);
      await actAs(c, customer);
      expect(await failure(c, "select public.create_return($1, 1)", [itemId])).toMatch(/shop team/);
    });
  });

  it("a shipped order that was cancelled (courier return) can be restocked once, not twice", async () => {
    await tx(async (c) => {
      const fx = await createVariant(3);
      const order = await createOrder(customer, "cod", [{ fx, qty: 1 }], c);
      await c.query("select public.place_cod_order($1)", [order]);
      await c.query("update public.orders set status = 'shipped' where id = $1", [order]);
      await c.query("update public.orders set status = 'cancelled' where id = $1", [order]);
      const { id } = await one<{ id: string }>(c, "select id from public.order_items where order_id = $1", [order]);
      await actAs(c, staff);
      const r = (await one<{ id: string }>(c, "select public.create_return($1, 1, 'RTO') as id", [id])).id;
      await c.query("select public.process_return($1, 'restock')", [r]);
      expect(await failure(c, "select public.create_return($1, 1)", [id])).toMatch(/return_exceeds_sold/);
      await actAsOwner(c);
      expect((await stockOf(c, fx.variantId)).on_hand).toBe(3);
    });
  });

  it("an order cancelled before shipping was already restocked, so it cannot be returned", async () => {
    await tx(async (c) => {
      const fx = await createVariant(3);
      const order = await createOrder(customer, "cod", [{ fx, qty: 1 }], c);
      await c.query("select public.place_cod_order($1)", [order]);
      await c.query("update public.orders set status = 'cancelled' where id = $1", [order]);
      const { id } = await one<{ id: string }>(c, "select id from public.order_items where order_id = $1", [order]);
      await actAs(c, staff);
      expect(await failure(c, "select public.create_return($1, 1)", [id])).toMatch(/return_exceeds_sold/);
    });
  });

  it("an order that has not shipped cannot be returned", async () => {
    const fx = await createVariant(2);
    await tx(async (c) => {
      const order = await createOrder(customer, "cod", [{ fx, qty: 1 }], c);
      await c.query("select public.place_cod_order($1)", [order]);
      const { id } = await one<{ id: string }>(c, "select id from public.order_items where order_id = $1", [order]);
      await actAs(c, staff);
      expect(await failure(c, "select public.create_return($1, 1)", [id])).toMatch(/shipped or delivered/);
    });
  });
});

describe("receiving and adjustments", () => {
  it("staff receive stock with a delivery note; the movement records who did it", async () => {
    const fx = await createVariant(0);
    await tx(async (c) => {
      await actAs(c, staff);
      expect((await one(c, "select public.receive_stock($1, 12, 'DN-0042 Kanpur workshop') as b", [fx.variantId])).b).toBe(12);
      expect(await failure(c, "select public.receive_stock($1, 3, '')", [fx.variantId])).toMatch(/delivery note/);
      expect(await failure(c, "select public.receive_stock($1, 0, 'DN-1')", [fx.variantId])).toMatch(/1 or more/);
      await actAsOwner(c);
      expect((await movementsOf(c, fx.variantId))[0]).toMatchObject({
        type: "purchase_receipt", quantity: 12, reference: "DN-0042 Kanpur workshop", created_by: staff,
      });
    });
  });

  it("every adjustment needs a reason", async () => {
    const fx = await createVariant(10);
    await tx(async (c) => {
      await actAs(c, admin);
      expect(await failure(c, "select public.adjust_stock($1, -1, '')", [fx.variantId])).toMatch(/reason/);
      expect(await failure(c, "select public.adjust_stock($1, -1, null)", [fx.variantId])).toMatch(/reason/);
    });
  });

  it("staff may adjust up to the limit; only admins go beyond it", async () => {
    const fx = await createVariant(20);
    await tx(async (c) => {
      await actAs(c, staff);
      expect((await one(c, "select public.adjust_stock($1, -5, 'Found 5 scuffed in count') as b", [fx.variantId])).b).toBe(15);
      expect(await failure(c, "select public.adjust_stock($1, -6, 'Big loss')", [fx.variantId])).toMatch(/adjust_limit/);
      expect(await failure(c, "select public.write_off_damaged($1, 6, 'Water damage')", [fx.variantId])).toMatch(/adjust_limit/);
      await actAsOwner(c);
      await actAs(c, admin);
      expect((await one(c, "select public.adjust_stock($1, -6, 'Big loss') as b", [fx.variantId])).b).toBe(9);
    });
  });

  it("the weekly count records the difference as an adjustment", async () => {
    const fx = await createVariant(10);
    await tx(async (c) => {
      await actAs(c, staff);
      expect((await one(c, "select public.count_stock($1, 8) as b", [fx.variantId])).b).toBe(8);
      expect((await one(c, "select public.count_stock($1, 8) as b", [fx.variantId])).b).toBe(8); // matches: no movement
      await actAsOwner(c);
      const moves = await movementsOf(c, fx.variantId);
      expect(moves).toHaveLength(2);
      expect(moves[1]).toMatchObject({ type: "adjustment", quantity: -2, balance_after: 8 });
      expect(moves[1].reason).toMatch(/counted 8, system said 10/);
    });
  });

  it("stock can never go negative or below what is reserved", async () => {
    const fx = await createVariant(3);
    await tx(async (c) => {
      const order = await createOrder(customer, "razorpay", [{ fx, qty: 2 }], c);
      await c.query("select public.reserve_order_stock($1)", [order]);
      await actAs(c, admin);
      expect(await failure(c, "select public.adjust_stock($1, -2, 'test')", [fx.variantId])).toMatch(/insufficient_stock/);
      expect(await failure(c, "select public.adjust_stock($1, -9, 'test')", [fx.variantId])).toMatch(/insufficient_stock/);
      expect((await one(c, "select public.adjust_stock($1, -1, 'test') as b", [fx.variantId])).b).toBe(2);
    });
  });

  it("customers and visitors cannot touch stock", async () => {
    const fx = await createVariant(3);
    await tx(async (c) => {
      await actAs(c, customer);
      expect(await failure(c, "select public.receive_stock($1, 5, 'DN')", [fx.variantId])).toMatch(/shop team/);
      expect(await failure(c, "select public.adjust_stock($1, 5, 'free bags')", [fx.variantId])).toMatch(/shop team/);
      expect(await failure(c, "select public.record_inventory_movement($1, 5, 'adjustment')", [fx.variantId])).toMatch(/permission denied/);
    });
    await tx(async (c) => {
      await actAs(c, null);
      expect(await failure(c, "select public.receive_stock($1, 5, 'DN')", [fx.variantId])).toMatch(/permission denied/);
      expect(await failure(c, "select public.reserve_order_stock(gen_random_uuid())")).toMatch(/permission denied/);
    });
  });
});

describe("the ledger is the only way stock changes", () => {
  it("direct updates and non-zero inserts are refused, even for the database owner and admins", async () => {
    const fx = await createVariant(4);
    await tx(async (c) => {
      expect(await failure(c, "update public.product_variants set stock_on_hand = 99 where id = $1", [fx.variantId])).toMatch(
        /only change through inventory movements/,
      );
      expect(await failure(c, "update public.product_variants set reserved_quantity = 1 where id = $1", [fx.variantId])).toMatch(
        /only change through inventory movements/,
      );
      expect(
        await failure(
          c,
          "insert into public.product_variants (product_id, colour_name, stock_on_hand) values ($1, 'Rouge', 5)",
          [fx.productId],
        ),
      ).toMatch(/start at 0/);
      await actAs(c, admin);
      expect(await failure(c, "update public.product_variants set stock_on_hand = 99 where id = $1", [fx.variantId])).toMatch(
        /only change through inventory movements/,
      );
    });
  });

  it("movements are append-only for everyone but the server", async () => {
    const fx = await createVariant(2);
    await tx(async (c) => {
      await actAs(c, admin);
      expect(await failure(c, "update public.inventory_movements set quantity = 100 where variant_id = $1", [fx.variantId])).toMatch(/permission denied/);
      expect(await failure(c, "delete from public.inventory_movements where variant_id = $1", [fx.variantId])).toMatch(/permission denied/);
      expect(
        await failure(c, "insert into public.inventory_movements (variant_id, quantity, type, balance_after) values ($1, 5, 'adjustment', 7)", [fx.variantId]),
      ).toMatch(/permission denied/);
    });
  });

  it("stock on hand equals the sum of movements for every colour", async () => {
    const { rows } = await pool.query("select * from public.inventory_ledger_mismatches()");
    expect(rows).toEqual([]);
  });

  it("new colours get a SKU automatically", async () => {
    const fx = await createVariant(0);
    const { sku } = await one<{ sku: string }>(pool, "select sku from public.product_variants where id = $1", [fx.variantId]);
    expect(sku).toMatch(/^YAL-TEST-NOI\d*$/);
  });
});

describe("low-stock alerts", () => {
  it("an alert is queued when a colour drops to the threshold, and when it sells out", async () => {
    const fx = await createVariant(12);
    await tx(async (c) => {
      await actAs(c, admin);
      await c.query("select public.adjust_stock($1, -2, 'test')", [fx.variantId]); // 10 = threshold
      await c.query("select public.adjust_stock($1, -1, 'test')", [fx.variantId]); // 9: already low, no new alert
      await c.query("select public.adjust_stock($1, -9, 'test')", [fx.variantId]); // 0: out
      await actAsOwner(c);
      const { rows } = await c.query("select kind, balance, threshold from public.stock_alerts where variant_id = $1 order by id", [fx.variantId]);
      expect(rows).toEqual([
        { kind: "low", balance: 10, threshold: 10 },
        { kind: "out", balance: 0, threshold: 10 },
      ]);
    });
  });
});

describe("roles and RLS", () => {
  it("staff cannot change prices, create products or edit colours", async () => {
    const fx = await createVariant(1);
    await tx(async (c) => {
      await actAs(c, staff);
      const up = await c.query("update public.products set price_inr_paise = 100 where id = $1", [fx.productId]);
      expect(up.rowCount).toBe(0);
      const vu = await c.query("update public.product_variants set price_inr_paise = 100 where id = $1", [fx.variantId]);
      expect(vu.rowCount).toBe(0);
      expect(
        await failure(c, "insert into public.products (name, slug, description) values ('X', 'x-staff', 'x')"),
      ).toMatch(/row-level security/);
      const del = await c.query("delete from public.products where id = $1", [fx.productId]);
      expect(del.rowCount).toBe(0);
    });
  });

  it("staff see stock, movements and every order; customers see none of it", async () => {
    const fx = await createVariant(2);
    const order = await createOrder(customer, "cod", [{ fx, qty: 1 }]);
    const other = await createUser("customer");
    await tx(async (c) => {
      await actAs(c, staff);
      expect((await c.query("select 1 from public.inventory_movements where variant_id = $1", [fx.variantId])).rowCount).toBe(1);
      expect((await c.query("select 1 from public.orders where id = $1", [order])).rowCount).toBe(1);
      expect((await c.query("select 1 from public.order_items where order_id = $1", [order])).rowCount).toBe(1);
      // …but cannot change an order's status
      expect((await c.query("update public.orders set status = 'shipped' where id = $1", [order])).rowCount).toBe(0);
    });
    await tx(async (c) => {
      await actAs(c, other);
      expect((await c.query("select 1 from public.inventory_movements")).rowCount).toBe(0);
      expect((await c.query("select 1 from public.order_returns")).rowCount).toBe(0);
      expect((await c.query("select 1 from public.orders where id = $1", [order])).rowCount).toBe(0);
      expect((await c.query("select 1 from public.store_settings")).rowCount).toBe(0);
    });
  });

  it("only admins change settings; staff cannot read the audit log", async () => {
    await tx(async (c) => {
      await actAs(c, staff);
      expect((await c.query("update public.store_settings set low_stock_threshold = 3")).rowCount).toBe(0);
      expect((await c.query("select 1 from public.audit_log")).rowCount).toBe(0);
      expect((await c.query("select 1 from public.store_settings")).rowCount).toBe(1);
      await actAsOwner(c);
      await actAs(c, admin);
      expect((await c.query("update public.store_settings set low_stock_threshold = 3")).rowCount).toBe(1);
      expect((await one(c, "select low_stock_threshold from public.store_settings")).low_stock_threshold).toBe(3);
    });
  });

  it("admin changes are written to the audit log with who did them", async () => {
    const fx = await createVariant(1);
    await tx(async (c) => {
      await actAs(c, admin);
      await c.query("update public.products set price_inr_paise = 420000 where id = $1", [fx.productId]);
      await c.query("update public.store_settings set staff_adjust_limit = 7");
      const { rows } = await c.query(
        "select actor, action, entity, details from public.audit_log where entity in ('products', 'store_settings') and actor = $1 order by id",
        [admin],
      );
      expect(rows).toHaveLength(2);
      expect(rows[0]).toMatchObject({ action: "update", entity: "products", details: { price_inr_paise: { from: 400000, to: 420000 } } });
      expect(rows[1]).toMatchObject({ entity: "store_settings", details: { staff_adjust_limit: { from: 5, to: 7 } } });
    });
  });

  it("the shop team can see each other's names but not customers' profiles", async () => {
    await tx(async (c) => {
      await actAs(c, staff);
      expect((await c.query("select 1 from public.profiles where id = $1", [admin])).rowCount).toBe(1);
      expect((await c.query("select 1 from public.profiles where id = $1", [customer])).rowCount).toBe(0);
    });
  });
});
