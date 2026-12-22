import { db } from "@/lib/db";
import { redis } from "@/lib/redis";

/** For load balancers and uptime checks: 200 only when Postgres and Redis both answer. */
export async function GET() {
  try {
    await Promise.all([db().query("SELECT 1"), (await redis()).ping()]);
    return Response.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ status: "error" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
