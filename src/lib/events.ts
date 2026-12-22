import { redis, redisSubscriber } from "./redis";
import type { OrderStatus } from "./order-status";

export const ORDER_CHANNEL = "orders:events";

export type OrderEvent = {
  type: "created" | "status_changed";
  orderId: string;
  number: number;
  status: OrderStatus;
  totalCents: number;
  customerName: string;
};

/** Sends an event to every server instance through Redis Pub/Sub. */
export async function publishOrderEvent(event: OrderEvent) {
  await (await redis()).publish(ORDER_CHANNEL, JSON.stringify(event));
}

// One Redis subscription per server process. Each open browser tab adds a listener to this set,
// so 100 tabs still use one Redis connection.
const globalForEvents = globalThis as unknown as { orderListeners?: Set<(e: OrderEvent) => void>; orderSubscribed?: Promise<void> };
const listeners = (globalForEvents.orderListeners ??= new Set());

export async function subscribeOrderEvents(listener: (event: OrderEvent) => void) {
  globalForEvents.orderSubscribed ??= redisSubscriber().then((sub) =>
    sub.subscribe(ORDER_CHANNEL, (message) => {
      const event = JSON.parse(message) as OrderEvent;
      for (const fn of listeners) fn(event);
    }),
  );
  await globalForEvents.orderSubscribed;
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
