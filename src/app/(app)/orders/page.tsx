import { ChevronLeftIcon, ChevronRightIcon, SearchIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { OrdersTable } from "@/components/orders-table";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, NativeSelect } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { ORDER_STATUSES } from "@/lib/order-status";
import { listCustomers, listOrders, listProducts } from "@/lib/orders";
import { ordersQuerySchema, type OrdersQuery } from "@/lib/validation";
import { NewOrderDialog } from "./new-order-dialog";

export const metadata: Metadata = { title: "Orders" };

export default function OrdersPage({ searchParams }: PageProps<"/orders">) {
  return (
    <>
      <PageHeader
        title="Orders"
        description="Search, filter and move orders through their life cycle."
        actions={
          <Suspense fallback={<Skeleton className="h-9 w-28" />}>
            <NewOrder />
          </Suspense>
        }
      />
      <Card>
        <CardContent className="grid gap-4 pt-5">
          <Suspense fallback={<Skeleton className="h-[640px]" />}>
            <Orders searchParams={searchParams} />
          </Suspense>
        </CardContent>
      </Card>
    </>
  );
}

async function NewOrder() {
  await requireUser();
  const [customers, products] = await Promise.all([listCustomers(), listProducts()]);
  return <NewOrderDialog customers={customers} products={products} />;
}

async function Orders({ searchParams }: { searchParams: PageProps<"/orders">["searchParams"] }) {
  await requireUser();
  const query = ordersQuerySchema.parse(await searchParams);
  const { orders, total, pageCount } = await listOrders(query);
  if (query.page > pageCount) redirect(pageHref(query, pageCount)); // e.g. an old link to page 99.
  return (
    <>
      {/* A plain GET form: filters live in the URL, so they work without JavaScript and can be shared. */}
      <form className="flex flex-wrap gap-2" role="search">
        <div className="relative min-w-56 flex-1">
          <SearchIcon className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input name="q" defaultValue={query.q} placeholder="Search customer, email or #order" className="pl-8" aria-label="Search orders" />
        </div>
        <NativeSelect name="status" defaultValue={query.status ?? ""} className="w-40 capitalize" aria-label="Filter by status">
          <option value="">All statuses</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" variant="outline">
          Apply
        </Button>
      </form>
      <OrdersTable orders={orders} editable />
      <Pagination query={query} total={total} pageCount={pageCount} />
    </>
  );
}

function pageHref(query: OrdersQuery, page: number) {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.status) params.set("status", query.status);
  params.set("page", String(page));
  return `/orders?${params}`;
}

function Pagination({ query, total, pageCount }: { query: OrdersQuery; total: number; pageCount: number }) {
  const href = (page: number) => pageHref(query, page);
  const page = query.page;
  return (
    <div className="flex items-center justify-between text-sm text-muted-foreground">
      <span>
        {total.toLocaleString("en-US")} orders · page {page} of {pageCount}
      </span>
      <div className="flex gap-2">
        <Button asChild variant="outline" size="sm" aria-disabled={page <= 1} className={page <= 1 ? "pointer-events-none opacity-50" : ""}>
          <Link href={href(page - 1)}>
            <ChevronLeftIcon /> Previous
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm" aria-disabled={page >= pageCount} className={page >= pageCount ? "pointer-events-none opacity-50" : ""}>
          <Link href={href(page + 1)}>
            Next <ChevronRightIcon />
          </Link>
        </Button>
      </div>
    </div>
  );
}
