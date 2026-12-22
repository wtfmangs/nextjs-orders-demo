import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { OrderError, createOrder, listOrders, updateOrderStatus } from "@/lib/orders";

async function anyCustomerAndProducts(count = 2) {
  const customer = await db().query<{ id: string }>("SELECT id FROM customers ORDER BY name LIMIT 1");
  const products = await db().query<{ id: string; price_cents: number }>("SELECT id, price_cents FROM products ORDER BY sku LIMIT $1", [count]);
  return { customerId: customer.rows[0].id, products: products.rows };
}

describe("createOrder", () => {
  it("computes the total from database prices", async () => {
    const { customerId, products } = await anyCustomerAndProducts(2);
    const order = await createOrder({ customerId, items: [{ productId: products[0].id, quantity: 3 }, { productId: products[1].id, quantity: 1 }] });
    expect(order.totalCents).toBe(products[0].price_cents * 3 + products[1].price_cents);
    expect(order.status).toBe("pending");

    const items = await db().query("SELECT quantity, unit_price_cents FROM order_items WHERE order_id = $1 ORDER BY quantity", [order.id]);
    expect(items.rows).toEqual([
      { quantity: 1, unit_price_cents: products[1].price_cents },
      { quantity: 3, unit_price_cents: products[0].price_cents },
    ]);
  });

  it("rejects an unknown product and writes nothing", async () => {
    const { customerId } = await anyCustomerAndProducts();
    const before = await db().query<{ n: number }>("SELECT COUNT(*)::int AS n FROM orders");
    await expect(createOrder({ customerId, items: [{ productId: "00000000-0000-4000-8000-000000000000", quantity: 1 }] })).rejects.toThrow(OrderError);
    const after = await db().query<{ n: number }>("SELECT COUNT(*)::int AS n FROM orders");
    expect(after.rows[0].n).toBe(before.rows[0].n);
  });
});

describe("updateOrderStatus", () => {
  it("follows the status rules", async () => {
    const { customerId, products } = await anyCustomerAndProducts(1);
    const order = await createOrder({ customerId, items: [{ productId: products[0].id, quantity: 1 }] });
    await updateOrderStatus(order.id, "paid");
    await expect(updateOrderStatus(order.id, "delivered")).rejects.toThrow("Cannot move an order from paid to delivered.");
    await updateOrderStatus(order.id, "shipped");
    const { rows } = await db().query("SELECT status FROM orders WHERE id = $1", [order.id]);
    expect(rows[0].status).toBe("shipped");
  });

  it('lets only one of two parallel "mark as paid" clicks win (row lock)', async () => {
    const { customerId, products } = await anyCustomerAndProducts(1);
    const order = await createOrder({ customerId, items: [{ productId: products[0].id, quantity: 1 }] });
    const results = await Promise.allSettled([updateOrderStatus(order.id, "paid"), updateOrderStatus(order.id, "paid")]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
  });
});

describe("listOrders", () => {
  it("filters by status and pages the results", async () => {
    const page = await listOrders({ status: "delivered", page: 1 });
    expect(page.orders.length).toBeGreaterThan(0);
    expect(page.orders.every((o) => o.status === "delivered")).toBe(true);
    expect(page.pageCount).toBe(Math.ceil(page.total / 15));
  });

  it("finds an order by its number, with or without #", async () => {
    const { orders } = await listOrders({ page: 1 });
    const target = orders[0];
    expect((await listOrders({ q: `#${target.number}`, page: 1 })).orders.map((o) => o.id)).toContain(target.id);
  });

  it("treats % and _ in the search as plain text", async () => {
    expect((await listOrders({ q: "%", page: 1 })).total).toBe(0);
    expect((await listOrders({ q: "_", page: 1 })).total).toBe(0);
  });
});

describe("listOrders past the last page", () => {
  it("still reports the real total, so the page can send the user back", async () => {
    const first = await listOrders({ page: 1 });
    const past = await listOrders({ page: first.pageCount + 5 });
    expect(past.orders).toHaveLength(0);
    expect(past.total).toBe(first.total);
    expect(past.pageCount).toBe(first.pageCount);
  });
});
