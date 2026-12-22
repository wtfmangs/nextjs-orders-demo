import { getCurrentUser } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { getRevenueByDay } from "@/lib/reports";
import { rangeSchema } from "@/lib/validation";

export async function GET(request: Request) {
  if (!(await getCurrentUser())) return new Response("Unauthorized", { status: 401 });
  const days = rangeSchema.parse(new URL(request.url).searchParams.get("range"));
  const rows = await getRevenueByDay(days);
  const csv = toCsv(
    ["date", "orders", "revenue_usd"],
    rows.map((r) => [r.day, r.orders, (r.revenueCents / 100).toFixed(2)]),
  );
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="revenue-last-${days}-days.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
