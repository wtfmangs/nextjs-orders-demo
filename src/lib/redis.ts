import { createClient } from "redis";
import { env } from "./env";

function connect() {
  const client = createClient({ url: env().REDIS_URL });
  client.on("error", (error) => console.error("[redis]", error.message));
  return client.connect();
}

type RedisClient = Awaited<ReturnType<typeof connect>>;
const globalForRedis = globalThis as unknown as { redis?: Promise<RedisClient>; redisSub?: Promise<RedisClient> };

/** Shared Redis client for normal commands (GET, SET, INCR, PUBLISH ...). One per server process. */
export function redis() {
  globalForRedis.redis ??= connect();
  return globalForRedis.redis;
}

/** A second connection only for SUBSCRIBE. Redis blocks other commands on a subscribed connection. */
export function redisSubscriber() {
  globalForRedis.redisSub ??= connect();
  return globalForRedis.redisSub;
}
