"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { OrderEvent } from "@/lib/events";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

/**
 * Opens one Server-Sent Events stream. When the server says an order changed,
 * we show a toast and call router.refresh(), which re-runs the Server Components with fresh data.
 */
export function LiveUpdates() {
  const router = useRouter();
  const [connected, setConnected] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const source = new EventSource("/api/orders/stream");
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false); // EventSource reconnects by itself.
    source.addEventListener("order", (message) => {
      const event = JSON.parse(message.data) as OrderEvent;
      toast(
        event.type === "created" ? `New order #${event.number}` : `Order #${event.number} is now ${event.status}`,
        { description: `${event.customerName} · ${formatCents(event.totalCents)}` },
      );
      // Many events at once (e.g. a burst of orders) cause only one refresh.
      clearTimeout(timer.current);
      timer.current = setTimeout(() => router.refresh(), 300);
    });
    return () => {
      clearTimeout(timer.current);
      source.close();
    };
  }, [router]);

  return (
    <span className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
      <span className={cn("size-2 rounded-full", connected ? "animate-pulse bg-success" : "bg-muted-foreground")} />
      {connected ? "Live" : "Connecting…"}
    </span>
  );
}
