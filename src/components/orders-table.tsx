import { StatusBadge } from "@/components/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { OrderRow } from "@/lib/orders";
import { StatusSelect } from "@/app/(app)/orders/status-select";

const dateTime = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC" });

/** `editable` = the full Orders page. Without it, a compact table that fits the dashboard card. */
export function OrdersTable({ orders, editable = false }: { orders: OrderRow[]; editable?: boolean }) {
  if (!orders.length) return <p className="py-10 text-center text-sm text-muted-foreground">No orders match.</p>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className={editable ? "" : "hidden sm:table-cell"}>Order</TableHead>
          <TableHead>Customer</TableHead>
          <TableHead>Status</TableHead>
          {editable && <TableHead className="hidden sm:table-cell">Items</TableHead>}
          {editable && <TableHead className="hidden md:table-cell">Created (UTC)</TableHead>}
          <TableHead className="text-right">Total</TableHead>
          {editable && <TableHead className="w-32">Action</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {orders.map((o) => (
          <TableRow key={o.id}>
            <TableCell className={cn("font-mono text-xs", !editable && "hidden sm:table-cell")}>#{o.number}</TableCell>
            <TableCell>
              <div className="font-medium">{o.customer_name}</div>
              {editable && <div className="text-xs text-muted-foreground">{o.customer_email}</div>}
            </TableCell>
            <TableCell>
              <StatusBadge status={o.status} />
            </TableCell>
            {editable && <TableCell className="hidden sm:table-cell tabular-nums">{o.item_count}</TableCell>}
            {editable && <TableCell className="hidden text-muted-foreground md:table-cell">{dateTime.format(new Date(o.created_at))}</TableCell>}
            <TableCell className="text-right font-medium tabular-nums">{formatCents(o.total_cents)}</TableCell>
            {editable && (
              <TableCell>
                <StatusSelect orderId={o.id} number={o.number} status={o.status} />
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
