"use client";

import { PlusIcon, Trash2Icon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label, NativeSelect } from "@/components/ui/input";
import { formatCents } from "@/lib/money";
import { createOrderAction } from "./actions";

type Option = { id: string; name: string };
type Product = Option & { price_cents: number };
type Line = { key: number; productId: string; quantity: number };

export function NewOrderDialog({ customers, products }: { customers: Option[]; products: Product[] }) {
  const [open, setOpen] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [lines, setLines] = useState<Line[]>([{ key: 0, productId: "", quantity: 1 }]);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const prices = new Map(products.map((p) => [p.id, p.price_cents]));
  // Preview only. The server computes the real total from database prices.
  const total = lines.reduce((sum, l) => sum + (prices.get(l.productId) ?? 0) * l.quantity, 0);
  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  function reset() {
    setCustomerId("");
    setLines([{ key: 0, productId: "", quantity: 1 }]);
    setError(undefined);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await createOrderAction({ customerId, items: lines.map(({ productId, quantity }) => ({ productId, quantity })) });
      if (!result.ok) return setError(result.error);
      toast.success(result.message);
      setOpen(false);
      reset();
    });
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (setOpen(next), next || reset())}>
      <DialogTrigger asChild>
        <Button>
          <PlusIcon />
          New order
        </Button>
      </DialogTrigger>
      <DialogContent>
        <div>
          <DialogTitle>New order</DialogTitle>
          <DialogDescription>Prices come from the product list.</DialogDescription>
        </div>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="customer">Customer</Label>
            <NativeSelect id="customer" required value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="" disabled>
                Choose a customer
              </option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">Products</legend>
            {lines.map((line, index) => (
              <div key={line.key} className="flex gap-2">
                <NativeSelect
                  aria-label={`Product ${index + 1}`}
                  required
                  value={line.productId}
                  onChange={(e) => update(line.key, { productId: e.target.value })}
                >
                  <option value="" disabled>
                    Choose a product
                  </option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id} disabled={lines.some((l) => l.key !== line.key && l.productId === p.id)}>
                      {p.name} · {formatCents(p.price_cents)}
                    </option>
                  ))}
                </NativeSelect>
                <Input
                  aria-label={`Quantity ${index + 1}`}
                  type="number"
                  min={1}
                  max={100}
                  required
                  className="w-20"
                  value={line.quantity}
                  onChange={(e) => update(line.key, { quantity: Number(e.target.value) })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove product ${index + 1}`}
                  disabled={lines.length === 1}
                  onClick={() => setLines((ls) => ls.filter((l) => l.key !== line.key))}
                >
                  <Trash2Icon />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="justify-self-start"
              disabled={lines.length >= Math.min(10, products.length)}
              onClick={() => setLines((ls) => [...ls, { key: Math.max(...ls.map((l) => l.key)) + 1, productId: "", quantity: 1 }])}
            >
              <PlusIcon />
              Add product
            </Button>
          </fieldset>
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          <div className="flex items-center justify-between border-t pt-4">
            <span className="text-sm text-muted-foreground">
              Total <span className="font-semibold text-foreground tabular-nums">{formatCents(total)}</span>
            </span>
            <Button type="submit" disabled={pending}>
              {pending ? "Creating…" : "Create order"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
