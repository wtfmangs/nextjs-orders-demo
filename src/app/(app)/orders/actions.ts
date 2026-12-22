"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { OrderError, createOrder, updateOrderStatus } from "@/lib/orders";
import { rateLimit } from "@/lib/rate-limit";
import { createOrderSchema, updateStatusSchema } from "@/lib/validation";

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };

/** Turns known errors into a message for the user. Unknown errors are logged, not shown. */
function fail(error: unknown): ActionResult {
  if (error instanceof OrderError) return { ok: false, error: error.message };
  console.error(error);
  return { ok: false, error: "Something went wrong. Try again." };
}

export async function createOrderAction(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = createOrderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  if (!(await rateLimit(`write:${user.id}`, 60, 60)).ok) return { ok: false, error: "Too many changes. Wait a minute." };
  try {
    const order = await createOrder(parsed.data);
    refresh();
    return { ok: true, message: `Order #${order.number} created.` };
  } catch (error) {
    return fail(error);
  }
}

export async function updateStatusAction(input: unknown): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = updateStatusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid status change." };
  if (!(await rateLimit(`write:${user.id}`, 60, 60)).ok) return { ok: false, error: "Too many changes. Wait a minute." };
  try {
    await updateOrderStatus(parsed.data.orderId, parsed.data.status);
    refresh();
    return { ok: true, message: `Order marked as ${parsed.data.status}.` };
  } catch (error) {
    return fail(error);
  }
}

/** Demo helper: creates an order for a random customer, so you can watch live updates in two tabs. */
export async function addDemoOrderAction(): Promise<ActionResult> {
  await requireUser();
  const customer = await db().query<{ id: string }>("SELECT id FROM customers ORDER BY random() LIMIT 1");
  const products = await db().query<{ id: string }>("SELECT id FROM products ORDER BY random() LIMIT 1 + floor(random() * 3)::int");
  if (!customer.rowCount || !products.rowCount) return { ok: false, error: "Seed the database first." };
  return createOrderAction({
    customerId: customer.rows[0].id,
    items: products.rows.map((p) => ({ productId: p.id, quantity: 1 + Math.floor(Math.random() * 2) })),
  });
}
