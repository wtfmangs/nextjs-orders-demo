import { z } from "zod";
import { ORDER_STATUSES } from "./order-status";

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email.")),
  password: z.string().min(1, "Enter your password.").max(200),
});

export const createOrderSchema = z.object({
  customerId: z.uuid("Choose a customer."),
  items: z
    .array(z.object({ productId: z.uuid("Choose a product."), quantity: z.coerce.number().int().min(1).max(100) }))
    .min(1, "Add at least one product.")
    .max(10)
    .refine((items) => new Set(items.map((i) => i.productId)).size === items.length, "Each product can appear once."),
});
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const updateStatusSchema = z.object({ orderId: z.uuid(), status: z.enum(ORDER_STATUSES) });

/** URL query for the orders table. Bad values fall back to safe defaults instead of throwing. */
export const ordersQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  status: z.enum(ORDER_STATUSES).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
});
export type OrdersQuery = z.infer<typeof ordersQuerySchema>;

export const RANGES = [7, 30, 90] as const;
export const rangeSchema = z.coerce
  .number()
  .refine((n): n is (typeof RANGES)[number] => (RANGES as readonly number[]).includes(n))
  .catch(30);
