import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { subscribeOrderEvents, type OrderEvent } from "@/lib/events";
import { createOrder } from "@/lib/orders";
import { rateLimit } from "@/lib/rate-limit";
import { redis } from "@/lib/redis";
import { createSession, deleteSession, getSessionUserId } from "@/lib/session-store";

describe("sessions", () => {
  it("creates, reads and deletes a session", async () => {
    const token = await createSession("user-1");
    expect(await getSessionUserId(token)).toBe("user-1");
    await deleteSession(token);
    expect(await getSessionUserId(token)).toBeNull();
  });

  it("stores only a hash of the token, with an expiry", async () => {
    const token = await createSession("user-2");
    const client = await redis();
    const keys = await client.keys("session:*");
    expect(keys.some((k) => k.includes(token))).toBe(false);
    const ttl = await client.ttl(keys[0]);
    expect(ttl).toBeGreaterThan(0);
  });

  it("rejects missing or oversized tokens without a lookup", async () => {
    expect(await getSessionUserId(undefined)).toBeNull();
    expect(await getSessionUserId("x".repeat(500))).toBeNull();
  });
});

describe("rate limit", () => {
  it("allows the limit, then blocks", async () => {
    const results = [];
    for (let i = 0; i < 4; i++) results.push((await rateLimit("test:login", 3, 60)).ok);
    expect(results).toEqual([true, true, true, false]);
    const last = await rateLimit("test:login", 3, 60);
    expect(last.retryAfterSeconds).toBeGreaterThan(0);
    expect(last.retryAfterSeconds).toBeLessThanOrEqual(60);
  });
});

describe("live order events", () => {
  it("delivers a created order to subscribers through Redis Pub/Sub", async () => {
    const received = new Promise<OrderEvent>((resolve) => {
      void subscribeOrderEvents(resolve);
    });
    await new Promise((r) => setTimeout(r, 100)); // Give SUBSCRIBE time to register.
    const customer = await db().query<{ id: string; name: string }>("SELECT id, name FROM customers LIMIT 1");
    const product = await db().query<{ id: string }>("SELECT id FROM products LIMIT 1");
    const order = await createOrder({ customerId: customer.rows[0].id, items: [{ productId: product.rows[0].id, quantity: 1 }] });
    await expect(received).resolves.toMatchObject({ type: "created", orderId: order.id, number: order.number, customerName: customer.rows[0].name });
  });
});
