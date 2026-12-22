import { Badge } from "@/components/ui/badge";
import type { OrderStatus } from "@/lib/order-status";
import { cn } from "@/lib/utils";

const STYLES: Record<OrderStatus, string> = {
  pending: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  paid: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400",
  shipped: "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-400",
  delivered: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  cancelled: "border-zinc-500/30 bg-zinc-500/10 text-zinc-600 dark:text-zinc-400",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <Badge className={cn("capitalize", STYLES[status])}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {status}
    </Badge>
  );
}
