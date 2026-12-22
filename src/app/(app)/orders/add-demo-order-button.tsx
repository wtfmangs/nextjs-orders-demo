"use client";

import { ZapIcon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { addDemoOrderAction } from "./actions";

export function AddDemoOrderButton() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await addDemoOrderAction();
          if (!result.ok) toast.error(result.error);
        })
      }
    >
      <ZapIcon />
      {pending ? "Adding…" : "Simulate order"}
    </Button>
  );
}
