# Orders Dashboard

A full-stack orders dashboard built with **Next.js 16 (App Router)**, **TypeScript**, **Tailwind CSS 4**, **PostgreSQL** and **Redis**.

- **Sign-in** with sessions stored in Redis and a Redis rate limit on login.
- **Dashboard** with KPI cards (change vs. the previous period), a revenue chart and recent orders.
- **Live updates**: a new or changed order appears in every open tab at once (Redis Pub/Sub + Server-Sent Events).
- **Orders**: search, filter, pagination, create orders, move orders through `pending → paid → shipped → delivered` (or `cancelled`).
- **Reports**: 7 / 30 / 90-day revenue and orders charts, top products, status breakdown, CSV export. Report queries are cached in Redis and refresh when an order changes.

![Dashboard](docs/screenshots/dashboard.png)

| Orders | Reports |
| --- | --- |
| ![Orders](docs/screenshots/orders.png) | ![Reports](docs/screenshots/reports.png) |

New to the code? Read [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md). It explains every part in plain language.

## Run it locally

You need Node.js 22.12+ and PostgreSQL 16 + Redis 7 (Docker Compose starts both).

```bash
docker compose up -d          # PostgreSQL on 5432, Redis on 6379
cp .env.example .env.local    # then set DEMO_PASSWORD to your own value
npm install
npm run db:migrate            # create the tables
npm run db:seed               # demo data: 12 products, 40 customers, ~90 days of orders
npm run dev                   # http://localhost:3000
```

Sign in with `DEMO_EMAIL` and `DEMO_PASSWORD` from `.env.local`. To see live updates, open the dashboard in two tabs and press **Simulate order** in one.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Develop, build and run the app |
| `npm run lint` / `typecheck` | ESLint and TypeScript checks |
| `npm test` | Unit tests + integration tests (real PostgreSQL and Redis) |
| `npm run test:e2e` | Playwright browser tests against the production build |
| `npm run db:migrate` / `db:seed` | Apply SQL migrations / load demo data (refuses to run in production) |

Integration tests use the `orders_test` database and Redis database `1` by default (`TEST_DATABASE_URL`, `TEST_REDIS_URL` change this). They drop and rebuild the test schema, and refuse a database whose name does not contain `test`.

## Project layout

```
db/migrations/        SQL schema (plain SQL, applied in order)
scripts/              migrate.ts, seed.ts
src/proxy.ts          sends signed-out visitors to /login
src/app/              pages, server actions, API routes (App Router)
src/components/       UI (shadcn/ui style), charts, tables
src/lib/              data access: db, redis, auth, orders, reports, events
tests/                unit, integration and e2e tests
```

## CI

GitHub Actions runs lint, type check, unit and integration tests, a production build and the Playwright tests against real PostgreSQL and Redis services on every push and pull request.
