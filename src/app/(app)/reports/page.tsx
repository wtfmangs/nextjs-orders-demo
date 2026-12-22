import { DownloadIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { OrdersBarChart } from "@/components/charts/orders-bar-chart";
import { RevenueChart } from "@/components/charts/revenue-chart";
import { KpiCards, KpiCardsSkeleton } from "@/components/kpi-cards";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth";
import { formatCents } from "@/lib/money";
import { getRevenueByDay, getStatusBreakdown, getTopProducts } from "@/lib/reports";
import { RANGES, rangeSchema } from "@/lib/validation";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Reports" };

export default function ReportsPage({ searchParams }: PageProps<"/reports">) {
  return (
    <>
      <PageHeader title="Reports" description="Sales numbers, cached in Redis and refreshed when orders change." />
      <Suspense fallback={<KpiCardsSkeleton />}>
        <Reports searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Reports({ searchParams }: { searchParams: PageProps<"/reports">["searchParams"] }) {
  await requireUser();
  const days = rangeSchema.parse((await searchParams).range);
  const [daily, top, statuses] = await Promise.all([getRevenueByDay(days), getTopProducts(days), getStatusBreakdown(days)]);
  const statusTotal = statuses.reduce((sum, s) => sum + s.orders, 0);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav className="inline-flex rounded-lg border bg-muted p-1" aria-label="Date range">
          {RANGES.map((r) => (
            <Link
              key={r}
              href={`/reports?range=${r}`}
              aria-current={r === days ? "page" : undefined}
              className={cn("rounded-md px-3 py-1 text-sm text-muted-foreground", r === days && "bg-background text-foreground shadow-xs")}
            >
              {r} days
            </Link>
          ))}
        </nav>
        <Button asChild variant="outline">
          {/* A normal link: the browser downloads the CSV that the route handler returns. */}
          <a href={`/api/reports/export?range=${days}`} download>
            <DownloadIcon /> Export CSV
          </a>
        </Button>
      </div>
      <Suspense fallback={<KpiCardsSkeleton />}>
        <KpiCards days={days} />
      </Suspense>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Card>
          <CardHeader>
            <CardTitle>Revenue per day</CardTitle>
            <CardDescription>Last {days} days (UTC)</CardDescription>
          </CardHeader>
          <CardContent>
            <RevenueChart data={daily} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Orders per day</CardTitle>
            <CardDescription>Last {days} days (UTC)</CardDescription>
          </CardHeader>
          <CardContent>
            <OrdersBarChart data={daily} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Top products</CardTitle>
            <CardDescription>By revenue</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-right">Units</TableHead>
                  <TableHead className="text-right">Revenue</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {top.map((p) => (
                  <TableRow key={p.name}>
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell className="text-right tabular-nums">{p.units}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatCents(p.revenueCents)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Orders by status</CardTitle>
            <CardDescription>{statusTotal.toLocaleString("en-US")} orders in range</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {statuses.map((s) => {
              const share = statusTotal ? (s.orders / statusTotal) * 100 : 0;
              return (
                <div key={s.status} className="grid gap-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <StatusBadge status={s.status} />
                    <span className="tabular-nums text-muted-foreground">
                      {s.orders} · {share.toFixed(0)}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-muted">
                    <div className="h-2 rounded-full bg-chart-1" style={{ width: `${share}%` }} />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

