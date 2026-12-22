import { TrendingDownIcon, TrendingUpIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { formatCents } from "@/lib/money";
import { getKpis } from "@/lib/reports";
import { cn } from "@/lib/utils";

function Delta({ current, previous }: { current: number; previous: number }) {
  if (!previous) return null;
  const change = ((current - previous) / previous) * 100;
  const up = change >= 0;
  const Icon = up ? TrendingUpIcon : TrendingDownIcon;
  return (
    <Badge className={cn(up ? "text-success" : "text-destructive")}>
      <Icon className="size-3" />
      {up ? "+" : ""}
      {change.toFixed(1)}%
    </Badge>
  );
}

export async function KpiCards({ days }: { days: number }) {
  await requireUser();
  const k = await getKpis(days);
  const cards = [
    { title: "Revenue", value: formatCents(k.revenueCents), current: k.revenueCents, previous: k.previousRevenueCents },
    { title: "Orders", value: k.orders.toLocaleString("en-US"), current: k.orders, previous: k.previousOrders },
    { title: "Average order", value: formatCents(k.avgOrderCents), current: k.avgOrderCents, previous: k.previousAvgOrderCents },
    { title: "Open orders", value: k.openOrders.toLocaleString("en-US"), hint: "Pending or paid, waiting to ship" },
  ];
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <Card key={card.title}>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardDescription>{card.title}</CardDescription>
              {"previous" in card && <Delta current={card.current!} previous={card.previous!} />}
            </div>
            <CardTitle className="text-2xl tabular-nums">{card.value}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">{card.hint ?? `vs. previous ${days} days`}</CardContent>
        </Card>
      ))}
    </div>
  );
}

export function KpiCardsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-[118px] rounded-xl" />
      ))}
    </div>
  );
}
