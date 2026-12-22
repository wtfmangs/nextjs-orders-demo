import { Pool, types } from "pg";
import { env } from "./env";

// Postgres returns bigint (int8) as a string. Our sums stay far below 2^53, so parse them as numbers.
types.setTypeParser(types.builtins.INT8, (value) => Number.parseInt(value, 10));

const globalForDb = globalThis as unknown as { pgPool?: Pool };

/** One shared connection pool per server process (kept across hot reloads in dev). */
export function db() {
  if (!globalForDb.pgPool) {
    globalForDb.pgPool = new Pool({ connectionString: env().DATABASE_URL, max: 10 });
  }
  return globalForDb.pgPool;
}
