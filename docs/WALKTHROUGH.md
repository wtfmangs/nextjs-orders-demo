# Walkthrough: how this app works

This guide explains each part of the app in plain words. Read it from top to bottom once. After that, you can explain every file in an interview.

Each section has three parts:

- **What**: what the part does.
- **Where**: the files.
- **Say it**: a short answer you can give in an interview.

## 1. The big picture

The app is an orders dashboard for a small online store. A manager signs in, sees sales numbers, manages orders and downloads reports. When an order changes, every open screen updates at once.

```mermaid
flowchart LR
  B[Browser] -->|page request| P[proxy.ts<br/>cookie check]
  P --> N[Next.js server<br/>Server Components + Server Actions]
  N -->|SQL| PG[(PostgreSQL<br/>orders, products, customers, users)]
  N -->|sessions, rate limit,<br/>report cache, Pub/Sub| R[(Redis)]
  R -->|order event| N
  N -->|Server-Sent Events| B
```

- **PostgreSQL** keeps the real data. It is the "source of truth".
- **Redis** keeps fast, short-lived data: sessions, counters, cached reports and live messages.
- **Next.js** renders the pages on the server and sends HTML to the browser.

## 2. Next.js App Router

**What.** Each folder in `src/app` is a URL. `page.tsx` is the page. `layout.tsx` wraps pages. The `(app)` folder is a *route group*: it shares one layout (the sidebar) but does not add `/app` to the URL.

**Where.** `src/app/(app)/layout.tsx`, `dashboard/page.tsx`, `orders/page.tsx`, `reports/page.tsx`.

**Server Components.** By default, a component runs on the server. It can read the database directly. No API call from the browser is necessary, and no database code goes to the browser. Files that start with `"use client"` run in the browser. We use them only where we need clicks or state: the chart, the new-order dialog, the status dropdown, the live-updates dot.

**Streaming with Suspense.** This app uses *Cache Components* (Next.js 16). The page shell (titles, sidebar) is static and shows at once. Each data part (KPI cards, chart, table) sits inside `<Suspense fallback={<Skeleton/>}>`. The user sees grey placeholders first. Then each part fills in when its query finishes. One slow query does not block the whole page.

**Server Actions.** A function with `"use server"` (for example `createOrderAction` in `src/app/(app)/orders/actions.ts`) runs on the server, but the browser can call it like a normal function. After a change we call `refresh()`, so the page shows new data.

**Route Handlers.** `src/app/api/.../route.ts` files are normal HTTP endpoints: the live stream, the CSV export and a health check.

**Say it.** "Pages are Server Components that read PostgreSQL through a small data layer. Each data section streams in behind its own Suspense boundary, so the shell is instant. Mutations are Server Actions that validate input with Zod, check the session, write in a transaction, then refresh the page."

## 3. Sign-in and security

**Where.** `src/app/login/actions.ts`, `src/lib/session-store.ts`, `src/lib/auth.ts`, `src/proxy.ts`.

**How sign-in works.**

1. The form posts email and password to the `login` Server Action.
2. Zod checks the input. The email is trimmed and lower-cased.
3. A Redis rate limit allows 5 tries per 15 minutes for each IP + email. This stops password guessing.
4. We load the user and compare the password with **bcrypt**. We never store plain passwords. If the email does not exist, we still run bcrypt on a dummy hash, so a wrong email and a wrong password take the same time. An attacker cannot find real emails by timing.
5. We make a random 256-bit token and save `session:<sha256(token)> → userId` in Redis with a 7-day expiry. Redis holds only the hash. A copy of the Redis data cannot be used to sign in.
6. The token goes to the browser in an **httpOnly** cookie (page JavaScript cannot read it), `secure` in production, `sameSite=lax`.

**Two checks on every request.**

- `proxy.ts` runs before each page. If there is no session cookie, it redirects to `/login`. This check is fast but weak: a cookie can be old or fake.
- `requireUser()` in `src/lib/auth.ts` is the real check. It looks up the token in Redis and the user in PostgreSQL. Every page section, action and API route calls it. React `cache()` makes sure it runs only once per request.

**Other protections.**

- All SQL uses parameters (`$1`, `$2`). User text never goes into the SQL string, so SQL injection is not possible.
- Search text escapes `%` and `_`, so a search for `%` does not match every row.
- Order prices come from the `products` table, never from the browser.
- Status changes are checked on the server (`src/lib/order-status.ts`), not only in the dropdown.
- CSV export blocks "formula injection" (a cell that starts with `=` could run in Excel).
- Server Actions in Next.js check the request origin, which protects against CSRF.

**Say it.** "Sessions are opaque random tokens. Redis stores only their SHA-256 hash with a TTL. The proxy does an optimistic cookie check, and a Data Access Layer function verifies the session next to every data read. Login is rate limited in Redis and uses bcrypt with a constant-time path for unknown emails."

## 4. PostgreSQL

**Where.** `db/migrations/001_init.sql`, `src/lib/orders.ts`, `src/lib/reports.ts`, `scripts/migrate.ts`.

**Tables.**

```mermaid
erDiagram
  customers ||--o{ orders : places
  orders ||--|{ order_items : has
  products ||--o{ order_items : "is in"
  users
```

**Design choices.**

- **Money in cents** (`integer`). Floats make rounding errors (`0.1 + 0.2 ≠ 0.3`). We format to dollars only on screen.
- **`order_status` enum** with `CHECK` rules. The database itself rejects bad data.
- **`order_items.unit_price_cents`** saves the price at the time of the order. A later price change does not change old orders.
- **Indexes** on `created_at`, `status` and foreign keys, because the dashboard filters and sorts by them.
- **Migrations** are plain SQL files. `migrate.ts` runs each file once, in a transaction, and records it in `schema_migrations`.

**Queries worth knowing.**

- **Transaction** (`createOrder`): insert the order and its items together. If one insert fails, `ROLLBACK` undoes both.
- **Row lock** (`updateOrderStatus`): `SELECT ... FOR UPDATE` locks the order row. If two people click "paid" at the same moment, the second waits, then sees the new status and is rejected. A test proves this.
- **Window function** (`listOrders`): `COUNT(*) OVER ()` returns the total row count with the page of rows, in one query. We need it for "page 2 of 11".
- **`generate_series`** (`getRevenueByDay`): makes one row per day and `LEFT JOIN`s the orders. Days with no orders show as 0, not as a gap in the chart.
- **`CASE` + `GROUP BY`** (`getKpis`): one query returns this period and the previous period, so the cards can show the change in %.

**Say it.** "I store money as integer cents, keep the price on each order line, and use a transaction for order creation and `SELECT … FOR UPDATE` for status changes, so two parallel updates cannot both win. Reports use `generate_series` to fill empty days and a window function for pagination counts."

## 5. Redis: four jobs

**Where.** `src/lib/redis.ts`, `session-store.ts`, `rate-limit.ts`, `reports.ts`, `events.ts`.

| Job | Redis feature | Why Redis |
| --- | --- | --- |
| Sessions | `SET key value EX 604800` | Fast lookup on every request, automatic expiry |
| Rate limit | `INCR` + `EXPIRE NX` in one `MULTI` | Atomic counter shared by all servers |
| Report cache | `GET` / `SET EX`, version key | Report SQL is heavy; cached answer is ~1 ms |
| Live updates | `PUBLISH` / `SUBSCRIBE` | Tells every server instance about a change |

**Cache invalidation with a version number.** Each cache key includes a version: `report:v12:kpis:30`. When an order changes, we run `INCR reports:version`. Now all reads use `v13`, so every old key is ignored at once and expires by itself after 5 minutes. We never need slow `KEYS` or `SCAN` to delete keys. This pattern is called **cache-aside** (read the cache, on a miss compute and save).

**Why two Redis connections.** A connection in `SUBSCRIBE` mode cannot run other commands. So `redis()` is for normal commands and `redisSubscriber()` is only for Pub/Sub.

**Say it.** "Redis handles sessions with TTLs, an atomic fixed-window rate limiter, a cache-aside layer for report queries with version-key invalidation, and Pub/Sub to fan out order events across server instances."

## 6. Live updates

```mermaid
sequenceDiagram
  participant A as Tab A
  participant S as Next.js server
  participant R as Redis
  participant B as Tab B
  B->>S: GET /api/orders/stream (stays open)
  S->>R: SUBSCRIBE orders:events (once per server)
  A->>S: createOrderAction()
  S->>S: INSERT in PostgreSQL (transaction)
  S->>R: INCR reports:version, PUBLISH orders:events
  R-->>S: message
  S-->>B: event: order (SSE)
  B->>B: toast + router.refresh()
```

- **Server-Sent Events (SSE)** is one long HTTP response that the server keeps writing to. It is simpler than WebSockets when only the server sends data, and the browser reconnects by itself.
- Each server process has **one** Redis subscription. Each open tab adds a listener to an in-memory set (`src/lib/events.ts`). 100 tabs still use one Redis connection.
- A comment line every 25 seconds (`: ping`) keeps proxies from closing the idle connection.
- The browser (`src/components/live-updates.tsx`) shows a toast and calls `router.refresh()`. Many events in a short time cause only one refresh (300 ms debounce).

**Say it.** "Mutations publish an event to Redis. Each server subscribes once and fans the event out to its open SSE connections. The client debounces and calls `router.refresh()`, which re-renders the Server Components with fresh data. Because Redis carries the event, it works with many server instances behind a load balancer."

## 7. UI

- **Tailwind CSS 4** with design tokens in `src/app/globals.css` (shadcn/ui neutral theme, light and dark mode from the OS setting).
- **Components** in `src/components/ui` follow the shadcn/ui style: small files you own, built on Radix UI (for the accessible dialog) and `class-variance-authority` (for button variants).
- **Charts** use Recharts. **Toasts** use Sonner. **Icons** use Lucide.
- Filters on the Orders page are a normal `GET` form. The filters live in the URL, so they work without JavaScript, and you can share or bookmark a filtered view.
- Accessibility: labels on every input, `aria-current` on the active link, `role="alert"` on errors, native `<select>` for keyboard and screen readers.

## 8. Tests and CI

| Type | Where | What it proves |
| --- | --- | --- |
| Unit (Vitest) | `tests/unit` | Status rules, CSV escaping, input validation, money format |
| Integration (Vitest) | `tests/integration` | Real PostgreSQL + Redis: prices from DB, transactions, row lock, cache hit and refresh, sessions, rate limit, Pub/Sub |
| End-to-end (Playwright) | `tests/e2e` | A real browser: sign-in, wrong password, create order, change status, sign out, CSV download |

`.github/workflows/ci.yml` starts PostgreSQL and Redis as services and runs lint, type check, all tests, the build and the browser tests on every push.

## 9. Questions an interviewer may ask

1. **Why Server Components?** Less JavaScript in the browser, and the server reads the database directly. No extra API layer for reads.
2. **Where do you validate?** On the server, with Zod, in every action and route. The browser checks are only for a better user experience.
3. **How do you stop a user from changing a price?** The client sends only product IDs and quantities. The server reads prices from PostgreSQL.
4. **What happens if two users change one order at once?** `SELECT … FOR UPDATE` makes the second wait. Then the status rule rejects it.
5. **How does the cache stay correct?** Every write bumps a version number that is part of each cache key. Old keys are ignored at once and also expire after 5 minutes.
6. **Why SSE and not WebSockets?** Data flows one way (server to browser). SSE is plain HTTP, reconnects by itself and needs no extra server.
7. **How would this scale to many servers?** Sessions, cache and events are in Redis, so any server can serve any request. Each server keeps one Redis subscription.
8. **Why integer cents?** Floating-point numbers cannot store most decimal values exactly.
9. **How do you test against a database?** Integration tests run on a separate `orders_test` database and Redis database 1. Setup rebuilds the schema and seeds known data.
10. **What would you add next?** Roles (admin vs. staff), an audit log of status changes, cursor pagination for very large tables, per-user time zones (reports use UTC now), and OpenTelemetry tracing.

## 10. Known limits (say these honestly)

- Reports group days in UTC.
- Offset pagination (`OFFSET`) is fine for thousands of rows. For millions, use cursor (keyset) pagination.
- One user role. A real store needs admin and staff roles.
- "Simulate order" is a demo button. Remove it before real use.
