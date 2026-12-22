import { redis } from "./redis";

/**
 * Fixed-window rate limit in Redis: INCR a counter, set its expiry on the first hit.
 * Both run in one MULTI, so they are atomic.
 */
export async function rateLimit(name: string, limit: number, windowSeconds: number) {
  const key = `ratelimit:${name}`;
  const client = await redis();
  const [count, , ttl] = (await client.multi().incr(key).expire(key, windowSeconds, "NX").ttl(key).exec()) as unknown as [number, number, number];
  return { ok: count <= limit, remaining: Math.max(0, limit - count), retryAfterSeconds: ttl };
}
