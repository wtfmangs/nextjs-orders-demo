import { describe, expect, it } from "vitest";
import { ORDER_STATUSES, canTransition, nextStatuses } from "@/lib/order-status";

describe("order status rules", () => {
  it("moves forward through the normal flow", () => {
    expect(canTransition("pending", "paid")).toBe(true);
    expect(canTransition("paid", "shipped")).toBe(true);
    expect(canTransition("shipped", "delivered")).toBe(true);
  });

  it("allows cancel only before shipping", () => {
    expect(canTransition("pending", "cancelled")).toBe(true);
    expect(canTransition("paid", "cancelled")).toBe(true);
    expect(canTransition("shipped", "cancelled")).toBe(false);
  });

  it("never moves backwards or out of a final state", () => {
    expect(canTransition("delivered", "pending")).toBe(false);
    expect(canTransition("shipped", "paid")).toBe(false);
    expect(nextStatuses("delivered")).toEqual([]);
    expect(nextStatuses("cancelled")).toEqual([]);
  });

  it("never allows a move to the same status", () => {
    for (const status of ORDER_STATUSES) expect(canTransition(status, status)).toBe(false);
  });
});
