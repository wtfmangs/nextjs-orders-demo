import { Client } from "pg";
import { createClient } from "redis";
import { migrate } from "../../scripts/migrate";
import { seed } from "../../scripts/seed";

export const TEST_EMAIL = "test@orders.dev";
export const TEST_PASSWORD = "test-password-123";

/** Runs once before the integration tests: fresh schema, seed data, empty Redis test database. */
export default async function setup({ provide }: { provide: (key: string, value: unknown) => void }) {
  const databaseUrl = process.env.TEST_DATABASE_URL ?? "postgres://orders:orders@localhost:5432/orders_test";
  const redisUrl = process.env.TEST_REDIS_URL ?? "redis://localhost:6379/1";
  if (!/test/.test(databaseUrl)) throw new Error("Integration tests need a database whose name contains 'test'.");

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await client.end();
  await migrate(databaseUrl);

  const seeder = new Client({ connectionString: databaseUrl });
  await seeder.connect();
  await seed(seeder, { email: TEST_EMAIL, password: TEST_PASSWORD, days: 30 });
  await seeder.end();

  const redis = await createClient({ url: redisUrl }).connect();
  await redis.flushDb();
  await redis.close();
  provide("ready", true);
}
