"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCents, formatCentsShort } from "@/lib/money";
import type { DailyRevenue } from "@/lib/reports";

const dayLabel = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export function RevenueChart({ data }: { data: DailyRevenue[] }) {
  return (
    <div className="h-72 w-full" role="img" aria-label="Revenue per day">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ left: 4, right: 8, top: 8 }}>
          <defs>
            <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--chart-1)" stopOpacity={0.35} />
              <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="day" tickFormatter={dayLabel} tickLine={false} axisLine={false} minTickGap={24} fontSize={12} stroke="var(--muted-foreground)" />
          <YAxis tickFormatter={(v: number) => formatCentsShort(v)} tickLine={false} axisLine={false} width={56} fontSize={12} stroke="var(--muted-foreground)" />
          <Tooltip
            contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}
            labelFormatter={(label) => dayLabel(String(label))}
            formatter={(value, name) => (name === "revenueCents" ? [formatCents(Number(value)), "Revenue"] : [value, "Orders"])}
          />
          <Area type="monotone" dataKey="revenueCents" stroke="var(--chart-1)" strokeWidth={2} fill="url(#revenueFill)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
