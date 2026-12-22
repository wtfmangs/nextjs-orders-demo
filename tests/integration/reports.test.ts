import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { createOrder } from "@/lib/orders";
import { redis } from "@/lib/redis";
import { getKpis, getRevenueByDay, getStatusBreakdown, getTopProducts } from "@/lib/reports";

describe("reports", () => {
  it("returns one row per day, with empty days as zero", async () => {
    const rows = await getRevenueByDay(90); // The test seed has only 30 days.
    expect(rows).toHaveLength(90);
    expect(rows[0]).toMatchObject({ revenueCents: 0, orders: 0 });
    expect(new Set(rows.map((r) => r.day)).size).toBe(90);
  });

  it("matches a direct SQL count", async () => {
    const kpis = await getKpis(7);
    const { rows } = await db().query<{ revenue: number; orders: number }>(
      "SELECT COALESCE(SUM(total_cents), 0)::bigint AS revenue, COUNT(*)::int AS orders FROM orders WHERE status <> 'cancelled' AND created_at >= now() - interval '7 days'",
    );
    expect(kpis.revenueCents).toBe(rows[0].revenue);
    expect(kpis.orders).toBe(rows[0].orders);
  });

  it("serves the second call from Redis, then refreshes after an order changes", async () => {
    const client = await redis();
    const first = await getStatusBreakdown(7);
    const version = (await client.get("reports:version")) ?? "0";
    expect(await client.exists(`report:v${version}:status:7`)).toBe(1);

    // Change the database behind the cache's back: the cached answer must not change.
    await db().query("UPDATE orders SET status = 'cancelled' WHERE id = (SELECT id FROM orders WHERE status = 'delivered' LIMIT 1)");
    expect(await getStatusBreakdown(7)).toEqual(first);

    // A real order goes through createOrder, which bumps the version, so reports refresh.
    const customer = await db().query<{ id: string }>("SELECT id FROM customers LIMIT 1");
    const product = await db().query<{ id: string }>("SELECT id FROM products LIMIT 1");
    await createOrder({ customerId: customer.rows[0].id, items: [{ productId: product.rows[0].id, quantity: 1 }] });
    expect(await getStatusBreakdown(7)).not.toEqual(first);
  });

  it("ranks top products by revenue", async () => {
    const top = await getTopProducts(30, 3);
    expect(top).toHaveLength(3);
    expect(top[0].revenueCents).toBeGreaterThanOrEqual(top[1].revenueCents);
  });
});
