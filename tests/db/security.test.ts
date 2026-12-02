import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { actAs, createOrder, createUser, createVariant, failure, one, pool, tx } from "./helpers";

// supabase/13_security_hardening.sql

let customer: string;
beforeAll(async () => {
  customer = await createUser("customer");
});
afterAll(async () => {
  await pool.end();
});

describe("API roles have no privileges they never need", () => {
  it("anon and authenticated hold no TRUNCATE / REFERENCES / TRIGGER on any table", async () => {
    const { rows } = await pool.query(
      `select table_name, grantee, privilege_type from information_schema.role_table_grants
       where table_schema = 'public' and grantee in ('anon', 'authenticated')
         and privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER')`,
    );
    expect(rows).toEqual([]);
  });

  it("a signed-in user cannot TRUNCATE (which would ignore RLS)", async () => {
    await tx(async (c) => {
      await actAs(c, customer);
      expect(await failure(c, "truncate public.orders cascade")).toMatch(/permission denied/);
      expect(await failure(c, "truncate public.reviews")).toMatch(/permission denied/);
    });
  });
});

describe("reviews stay with bags the customer bought", () => {
  it("a buyer can edit their review but cannot move it onto a bag they never bought", async () => {
    const bought = await createVariant(3);
    const other = await createVariant(3);
    await tx(async (c) => {
      const order = await createOrder(customer, "cod", [{ fx: bought, qty: 1 }], c);
      await c.query("select public.place_cod_order($1)", [order]);
      await c.query("update public.orders set status = 'shipped' where id = $1", [order]);
      await c.query("update public.orders set status = 'delivered' where id = $1", [order]);

      await actAs(c, customer);
      const { id } = await one<{ id: string }>(
        c,
        `insert into public.reviews (product_id, user_id, author_name, rating, body)
         values ($1, $2, 'A buyer', 5, 'Lovely leather, well made.') returning id`,
        [bought.productId, customer],
      );
      expect((await c.query("update public.reviews set rating = 4 where id = $1", [id])).rowCount).toBe(1);
      expect(await failure(c, "update public.reviews set product_id = $2 where id = $1", [id, other.productId])).toMatch(
        /row-level security/,
      );
    });
  });
});

describe("payments", () => {
  it("one Razorpay payment id can belong to only one order", async () => {
    const fx = await createVariant(2);
    await tx(async (c) => {
      const a = await createOrder(customer, "razorpay", [{ fx, qty: 1 }], c);
      const b = await createOrder(customer, "razorpay", [{ fx, qty: 1 }], c);
      await c.query("update public.orders set razorpay_payment_id = 'pay_TEST123456' where id = $1", [a]);
      expect(
        await failure(c, "update public.orders set razorpay_payment_id = 'pay_TEST123456' where id = $1", [b]),
      ).toMatch(/duplicate key/);
    });
  });
});
