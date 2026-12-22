import type { PoolClient } from "pg";
import { db } from "./db";
import { publishOrderEvent } from "./events";
import { canTransition, type OrderStatus } from "./order-status";
import { invalidateReports } from "./reports";
import type { CreateOrderInput, OrdersQuery } from "./validation";

export const PAGE_SIZE = 15;

export type OrderRow = {
  id: string;
  number: number;
  status: OrderStatus;
  total_cents: number;
  created_at: Date;
  customer_name: string;
  customer_email: string;
  item_count: number;
};

export class OrderError extends Error {}

/** Escapes % and _ so a search for "50%" matches the text "50%", not "50 then anything". */
const likePattern = (text: string) => `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export async function listOrders({ q, status, page }: OrdersQuery) {
  const search = q ? q.replace(/^#/, "") : null;
  const { rows } = await db().query<OrderRow & { total_count: number }>(
    `SELECT o.id, o.number, o.status, o.total_cents, o.created_at,
            c.name AS customer_name, c.email AS customer_email,
            (SELECT COALESCE(SUM(quantity), 0) FROM order_items i WHERE i.order_id = o.id)::int AS item_count,
            COUNT(*) OVER ()::int AS total_count
       FROM orders o
       JOIN customers c ON c.id = o.customer_id
      WHERE ($1::order_status IS NULL OR o.status = $1)
        AND ($2::text IS NULL OR c.name ILIKE $3 OR c.email ILIKE $3 OR o.number::text = $2)
      ORDER BY o.created_at DESC
      LIMIT $4 OFFSET $5`,
    [status ?? null, search, search ? likePattern(search) : null, PAGE_SIZE, (page - 1) * PAGE_SIZE],
  );
  let total = rows[0]?.total_count ?? 0;
  if (!rows.length && page > 1) {
    // Page is past the end: the window count is empty, so count the matches on their own.
    const count = await db().query<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM orders o JOIN customers c ON c.id = o.customer_id
        WHERE ($1::order_status IS NULL OR o.status = $1)
          AND ($2::text IS NULL OR c.name ILIKE $3 OR c.email ILIKE $3 OR o.number::text = $2)`,
      [status ?? null, search, search ? likePattern(search) : null],
    );
    total = count.rows[0].n;
  }
  return { orders: rows, total, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function listCustomers() {
  const { rows } = await db().query<{ id: string; name: string }>("SELECT id, name FROM customers ORDER BY name");
  return rows;
}

export async function listProducts() {
  const { rows } = await db().query<{ id: string; name: string; price_cents: number }>(
    "SELECT id, name, price_cents FROM products ORDER BY name",
  );
  return rows;
}

async function inTransaction<T>(fn: (client: PoolClient) => Promise<T>) {
  const client = await db().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Creates an order. Prices come from the products table, never from the browser,
 * so a user cannot change what they pay.
 */
export async function createOrder({ customerId, items }: CreateOrderInput) {
  const order = await inTransaction(async (client) => {
    const customer = await client.query<{ name: string }>("SELECT name FROM customers WHERE id = $1", [customerId]);
    if (!customer.rowCount) throw new OrderError("Customer not found.");

    const products = await client.query<{ id: string; price_cents: number }>(
      "SELECT id, price_cents FROM products WHERE id = ANY($1::uuid[])",
      [items.map((i) => i.productId)],
    );
    const prices = new Map(products.rows.map((p) => [p.id, p.price_cents]));
    if (prices.size !== items.length) throw new OrderError("A product was not found.");

    const total = items.reduce((sum, i) => sum + prices.get(i.productId)! * i.quantity, 0);
    const created = await client.query<{ id: string; number: number; status: OrderStatus }>(
      "INSERT INTO orders (customer_id, total_cents) VALUES ($1, $2) RETURNING id, number, status",
      [customerId, total],
    );
    const { id } = created.rows[0];
    await client.query(
      `INSERT INTO order_items (order_id, product_id, quantity, unit_price_cents)
       SELECT $1, p, q, pr FROM unnest($2::uuid[], $3::int[], $4::int[]) AS x(p, q, pr)`,
      [id, items.map((i) => i.productId), items.map((i) => i.quantity), items.map((i) => prices.get(i.productId))],
    );
    return { ...created.rows[0], totalCents: total, customerName: customer.rows[0].name };
  });

  await afterChange({ type: "created", orderId: order.id, number: order.number, status: order.status, totalCents: order.totalCents, customerName: order.customerName });
  return order;
}

/** Moves an order to a new status. Row lock (FOR UPDATE) stops two people changing it at once. */
export async function updateOrderStatus(orderId: string, to: OrderStatus) {
  const order = await inTransaction(async (client) => {
    const { rows } = await client.query<{ number: number; status: OrderStatus; total_cents: number; customer_name: string }>(
      `SELECT o.number, o.status, o.total_cents, c.name AS customer_name
         FROM orders o JOIN customers c ON c.id = o.customer_id
        WHERE o.id = $1 FOR UPDATE OF o`,
      [orderId],
    );
    const current = rows[0];
    if (!current) throw new OrderError("Order not found.");
    if (!canTransition(current.status, to)) throw new OrderError(`Cannot move an order from ${current.status} to ${to}.`);
    await client.query("UPDATE orders SET status = $2, updated_at = now() WHERE id = $1", [orderId, to]);
    return current;
  });

  await afterChange({ type: "status_changed", orderId, number: order.number, status: to, totalCents: order.total_cents, customerName: order.customer_name });
}

/** After a change: drop cached reports, then tell every open dashboard. */
async function afterChange(event: Parameters<typeof publishOrderEvent>[0]) {
  await invalidateReports();
  await publishOrderEvent(event);
}
