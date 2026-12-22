// Fills the database with realistic demo data: 12 products, 40 customers, ~90 days of orders.
// It wipes existing demo data first, so it refuses to run in production.
import bcrypt from "bcryptjs";
import { Client } from "pg";

const PRODUCTS: [string, string, number][] = [
  ["KB-101", "Mechanical Keyboard", 8900],
  ["MS-202", "Wireless Mouse", 2900],
  ["MN-303", '27" 4K Monitor', 32900],
  ["HD-404", "Noise-Cancelling Headphones", 19900],
  ["WC-505", "1080p Webcam", 5900],
  ["DK-606", "USB-C Dock", 12900],
  ["LS-707", "Laptop Stand", 3900],
  ["CH-808", "Ergonomic Chair", 44900],
  ["DS-909", "Standing Desk", 52900],
  ["MC-110", "USB Microphone", 9900],
  ["SS-211", "1TB Portable SSD", 10900],
  ["LP-312", "LED Desk Lamp", 3400],
];

const FIRST = ["Ava", "Liam", "Mia", "Noah", "Zoe", "Ethan", "Isla", "Lucas", "Aria", "Mason", "Nora", "Leo", "Ivy", "Owen", "Ruby", "Eli", "Maya", "Kai", "Lena", "Omar"];
const LAST = ["Patel", "Garcia", "Kim", "Nguyen", "Smith", "Rossi", "Khan", "Silva", "Chen", "Brown"];
const CITIES = ["Austin", "Seattle", "Denver", "Chicago", "Boston", "Atlanta", "Portland", "San Diego", "Miami", "New York"];

/** Small deterministic random generator, so every seed run makes the same data. */
export function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type SeedOptions = { email: string; password: string; days?: number; now?: Date };

export async function seed(client: Client, { email, password, days = 90, now = new Date() }: SeedOptions) {
  const rand = mulberry32(42);
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];
  const passwordHash = await bcrypt.hash(password, 12);

  await client.query("BEGIN");
  try {
    await client.query("TRUNCATE order_items, orders, customers, products RESTART IDENTITY CASCADE");
    await client.query(
      `INSERT INTO users (email, name, password_hash) VALUES ($1, 'Demo Manager', $2)
       ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
      [email.toLowerCase(), passwordHash],
    );

    const products = await client.query<{ id: string; price_cents: number }>(
      `INSERT INTO products (sku, name, price_cents)
       SELECT * FROM unnest($1::text[], $2::text[], $3::int[]) RETURNING id, price_cents`,
      [PRODUCTS.map((p) => p[0]), PRODUCTS.map((p) => p[1]), PRODUCTS.map((p) => p[2])],
    );

    const names: string[] = [];
    for (const first of FIRST) for (let k = 0; k < 2; k++) names.push(`${first} ${pick(LAST)}`);
    const customers = await client.query<{ id: string }>(
      `INSERT INTO customers (name, email, city)
       SELECT * FROM unnest($1::text[], $2::text[], $3::text[]) RETURNING id`,
      [names, names.map((n, i) => `${n.toLowerCase().replace(" ", ".")}${i}@example.com`), names.map(() => pick(CITIES))],
    );

    const orderRows: { customerId: string; status: string; createdAt: Date; items: { productId: string; qty: number; price: number }[] }[] = [];
    for (let d = days - 1; d >= 0; d--) {
      const day = new Date(now.getTime() - d * 86_400_000);
      const weekend = day.getUTCDay() === 0 || day.getUTCDay() === 6;
      // Slow growth over time, fewer orders on weekends.
      const count = Math.round((6 + (days - d) / 12) * (weekend ? 0.6 : 1) + rand() * 4);
      for (let i = 0; i < count; i++) {
        const createdAt = new Date(day.getTime() - Math.floor(rand() * 86_400_000));
        if (createdAt > now) continue;
        const status =
          rand() < 0.04 ? "cancelled" : d > 10 ? "delivered" : d > 5 ? pick(["shipped", "delivered"]) : d > 1 ? pick(["paid", "shipped"]) : pick(["pending", "paid"]);
        const lines = 1 + Math.floor(rand() * 3);
        const chosen = new Map<string, { productId: string; qty: number; price: number }>();
        for (let l = 0; l < lines; l++) {
          const product = pick(products.rows);
          chosen.set(product.id, { productId: product.id, qty: 1 + Math.floor(rand() * 2), price: product.price_cents });
        }
        orderRows.push({ customerId: pick(customers.rows).id, status, createdAt, items: [...chosen.values()] });
      }
    }
    orderRows.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    const orders = await client.query<{ id: string }>(
      `INSERT INTO orders (customer_id, status, total_cents, created_at, updated_at)
       SELECT c, s::order_status, t, ts, ts FROM unnest($1::uuid[], $2::text[], $3::int[], $4::timestamptz[]) AS x(c, s, t, ts)
       ORDER BY ts RETURNING id`,
      [
        orderRows.map((o) => o.customerId),
        orderRows.map((o) => o.status),
        orderRows.map((o) => o.items.reduce((sum, i) => sum + i.qty * i.price, 0)),
        orderRows.map((o) => o.createdAt.toISOString()),
      ],
    );

    const items = orderRows.flatMap((o, index) => o.items.map((i) => ({ ...i, orderId: orders.rows[index].id })));
    await client.query(
      `INSERT INTO order_items (order_id, product_id, quantity, unit_price_cents)
       SELECT * FROM unnest($1::uuid[], $2::uuid[], $3::int[], $4::int[])`,
      [items.map((i) => i.orderId), items.map((i) => i.productId), items.map((i) => i.qty), items.map((i) => i.price)],
    );
    await client.query("COMMIT");
    return { orders: orderRows.length, customers: customers.rowCount, products: products.rowCount };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { DATABASE_URL, DEMO_EMAIL = "demo@orders.dev", DEMO_PASSWORD, NODE_ENV } = process.env;
  if (NODE_ENV === "production") throw new Error("Refusing to seed: NODE_ENV is production (seed deletes data).");
  if (!DATABASE_URL) throw new Error("DATABASE_URL is not set");
  if (!DEMO_PASSWORD || DEMO_PASSWORD.length < 8) throw new Error("Set DEMO_PASSWORD (8+ characters) before seeding.");
  const client = new Client({ connectionString: DATABASE_URL });
  client
    .connect()
    .then(() => seed(client, { email: DEMO_EMAIL, password: DEMO_PASSWORD }))
    .then((result) => console.log("seeded", result))
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => client.end());
}
