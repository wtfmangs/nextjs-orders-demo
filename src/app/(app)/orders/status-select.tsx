"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { NativeSelect } from "@/components/ui/input";
import { nextStatuses, type OrderStatus } from "@/lib/order-status";
import { updateStatusAction } from "./actions";

/** Shows only the moves the rules allow. The server checks the rules again, so the browser is never trusted. */
export function StatusSelect({ orderId, number, status }: { orderId: string; number: number; status: OrderStatus }) {
  const [pending, startTransition] = useTransition();
  const options = nextStatuses(status);
  if (!options.length) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <NativeSelect
      aria-label={`Change status of order ${number}`}
      className="h-8 w-32 text-xs"
      disabled={pending}
      value=""
      onChange={(event) => {
        const to = event.target.value as OrderStatus;
        startTransition(async () => {
          const result = await updateStatusAction({ orderId, status: to });
          if (result.ok) toast.success(result.message);
          else toast.error(result.error);
        });
      }}
    >
      <option value="" disabled>
        {pending ? "Saving…" : "Move to…"}
      </option>
      {options.map((option) => (
        <option key={option} value={option} className="capitalize">
          {option}
        </option>
      ))}
    </NativeSelect>
  );
}
