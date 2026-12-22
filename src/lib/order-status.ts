export const ORDER_STATUSES = ["pending", "paid", "shipped", "delivered", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Allowed moves. An order only moves forward; it can be cancelled until it ships. */
const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ["paid", "cancelled"],
  paid: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
};

export const nextStatuses = (from: OrderStatus) => TRANSITIONS[from];
export const canTransition = (from: OrderStatus, to: OrderStatus) => TRANSITIONS[from].includes(to);
