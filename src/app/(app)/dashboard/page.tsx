import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { RevenueChart } from "@/components/charts/revenue-chart";
import { KpiCards, KpiCardsSkeleton } from "@/components/kpi-cards";
import { OrdersTable } from "@/components/orders-table";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { listOrders } from "@/lib/orders";
import { getRevenueByDay } from "@/lib/reports";
import { AddDemoOrderButton } from "../orders/add-demo-order-button";

export const metadata: Metadata = { title: "Dashboard" };

// The static parts (titles, layout) render at once. Each data part streams in behind its own <Suspense>.
export default function DashboardPage() {
  return (
    <>
      <PageHeader title="Dashboard" description="Store performance for the last 30 days." actions={<AddDemoOrderButton />} />
      <Suspense fallback={<KpiCardsSkeleton />}>
        <KpiCards days={30} />
      </Suspense>
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Revenue</CardTitle>
            <CardDescription>Per day, cancelled orders excluded</CardDescription>
          </CardHeader>
          <CardContent>
            <Suspense fallback={<Skeleton className="h-72" />}>
              <Revenue />
            </Suspense>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div className="grid gap-1.5">
              <CardTitle>Recent orders</CardTitle>
              <CardDescription>Updates live</CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/orders">View all</Link>
            </Button>
          </CardHeader>
          <CardContent>
            <Suspense fallback={<Skeleton className="h-72" />}>
              <RecentOrders />
            </Suspense>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

async function Revenue() {
  await requireUser();
  return <RevenueChart data={await getRevenueByDay(30)} />;
}

async function RecentOrders() {
  await requireUser();
  const { orders } = await listOrders({ page: 1 });
  return <OrdersTable orders={orders.slice(0, 6)} />;
}
