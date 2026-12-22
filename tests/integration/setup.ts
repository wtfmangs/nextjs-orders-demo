import { afterAll } from "vitest";

/** Closes the shared Postgres pool and Redis clients after each test file, so the process can exit. */
afterAll(async () => {
  const g = globalThis as unknown as { pgPool?: { end(): Promise<void> }; redis?: Promise<{ close(): Promise<void> }>; redisSub?: Promise<{ close(): Promise<void> }>; orderSubscribed?: unknown };
  await g.pgPool?.end();
  await (await g.redis)?.close();
  await (await g.redisSub)?.close();
  delete g.pgPool;
  delete g.redis;
  delete g.redisSub;
  delete g.orderSubscribed;
});
