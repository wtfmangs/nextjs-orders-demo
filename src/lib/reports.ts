import { db } from "./db";
import { redis } from "./redis";
import type { OrderStatus } from "./order-status";

const CACHE_TTL_SECONDS = 300;
const VERSION_KEY = "reports:version";

/**
 * Cache-aside with Redis. The key includes a version number. A new order bumps the version,
 * so every old report key is ignored at once and expires by itself. No slow KEYS/SCAN needed.
 */
async function cached<T>(name: string, compute: () => Promise<T>): Promise<T> {
  const client = await redis();
  const version = (await client.get(VERSION_KEY)) ?? "0";
  const key = `report:v${version}:${name}`;
  const hit = await client.get(key);
  if (hit) return JSON.parse(hit) as T;
  const value = await compute();
  await client.set(key, JSON.stringify(value), { EX: CACHE_TTL_SECONDS });
  return value;
}

export async function invalidateReports() {
  await (await redis()).incr(VERSION_KEY);
}

export type Kpis = {
  revenueCents: number;
  previousRevenueCents: number;
  orders: number;
  previousOrders: number;
  avgOrderCents: number;
  previousAvgOrderCents: number;
  openOrders: number;
};

/** Totals for the last N days and the N days before, so the cards can show the change in %. */
export function getKpis(days: number) {
  return cached(`kpis:${days}`, async () => {
    const { rows } = await db().query<{ period: "current" | "previous"; revenue: number; orders: number }>(
      `SELECT CASE WHEN created_at >= now() - make_interval(days => $1) THEN 'current' ELSE 'previous' END AS period,
              COALESCE(SUM(total_cents), 0)::bigint AS revenue,
              COUNT(*)::int AS orders
         FROM orders
        WHERE status <> 'cancelled' AND created_at >= now() - make_interval(days => $1 * 2)
        GROUP BY 1`,
      [days],
    );
    const open = await db().query<{ count: number }>("SELECT COUNT(*)::int AS count FROM orders WHERE status IN ('pending', 'paid')");
    const current = rows.find((r) => r.period === "current") ?? { revenue: 0, orders: 0 };
    const previous = rows.find((r) => r.period === "previous") ?? { revenue: 0, orders: 0 };
    const avg = (r: { revenue: number; orders: number }) => (r.orders ? Math.round(r.revenue / r.orders) : 0);
    return {
      revenueCents: current.revenue,
      previousRevenueCents: previous.revenue,
      orders: current.orders,
      previousOrders: previous.orders,
      avgOrderCents: avg(current),
      previousAvgOrderCents: avg(previous),
      openOrders: open.rows[0].count,
    } satisfies Kpis;
  });
}

export type DailyRevenue = { day: string; revenueCents: number; orders: number };

/** One row per day (UTC). generate_series makes days with no orders show as 0, not a gap. */
export function getRevenueByDay(days: number) {
  return cached(`revenue-by-day:${days}`, async () => {
    const { rows } = await db().query<DailyRevenue>(
      `SELECT to_char(d.day, 'YYYY-MM-DD') AS "day",
              COALESCE(SUM(o.total_cents), 0)::bigint AS "revenueCents",
              COUNT(o.id)::int AS "orders"
         FROM generate_series(
                date_trunc('day', now() AT TIME ZONE 'UTC') - make_interval(days => $1 - 1),
                date_trunc('day', now() AT TIME ZONE 'UTC'),
                interval '1 day') AS d(day)
         LEFT JOIN orders o
           ON o.status <> 'cancelled'
          AND o.created_at >= d.day AT TIME ZONE 'UTC'
          AND o.created_at <  (d.day + interval '1 day') AT TIME ZONE 'UTC'
        GROUP BY d.day
        ORDER BY d.day`,
      [days],
    );
    return rows;
  });
}

export type TopProduct = { name: string; units: number; revenueCents: number };

export function getTopProducts(days: number, limit = 5) {
  return cached(`top-products:${days}:${limit}`, async () => {
    const { rows } = await db().query<TopProduct>(
      `SELECT p.name, SUM(i.quantity)::int AS "units", SUM(i.quantity * i.unit_price_cents)::bigint AS "revenueCents"
         FROM order_items i
         JOIN orders o ON o.id = i.order_id
         JOIN products p ON p.id = i.product_id
        WHERE o.status <> 'cancelled' AND o.created_at >= now() - make_interval(days => $1)
        GROUP BY p.id, p.name
        ORDER BY "revenueCents" DESC
        LIMIT $2`,
      [days, limit],
    );
    return rows;
  });
}

export type StatusCount = { status: OrderStatus; orders: number };

export function getStatusBreakdown(days: number) {
  return cached(`status:${days}`, async () => {
    const { rows } = await db().query<StatusCount>(
      `SELECT status, COUNT(*)::int AS orders
         FROM orders WHERE created_at >= now() - make_interval(days => $1)
        GROUP BY status ORDER BY array_position(enum_range(NULL::order_status), status)`,
      [days],
    );
    return rows;
  });
}
