import { describe, expect, it } from "vitest";
import { formatCents } from "@/lib/money";
import { createOrderSchema, loginSchema, ordersQuerySchema, rangeSchema } from "@/lib/validation";

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

describe("validation", () => {
  it("normalises the login email", () => {
    expect(loginSchema.parse({ email: "  Demo@Orders.DEV ", password: "x" }).email).toBe("demo@orders.dev");
  });

  it("rejects an order with the same product twice", () => {
    const result = createOrderSchema.safeParse({ customerId: id(1), items: [{ productId: id(2), quantity: 1 }, { productId: id(2), quantity: 3 }] });
    expect(result.success).toBe(false);
  });

  it("rejects zero, negative and huge quantities", () => {
    for (const quantity of [0, -1, 101, 1.5]) {
      expect(createOrderSchema.safeParse({ customerId: id(1), items: [{ productId: id(2), quantity }] }).success).toBe(false);
    }
  });

  it("turns form strings into numbers", () => {
    const parsed = createOrderSchema.parse({ customerId: id(1), items: [{ productId: id(2), quantity: "3" }] });
    expect(parsed.items[0].quantity).toBe(3);
  });

  it("uses safe defaults for bad URL filters instead of failing", () => {
    expect(ordersQuerySchema.parse({ page: "-4", status: "hacked" })).toEqual({ page: 1, status: undefined, q: undefined });
    expect(ordersQuerySchema.parse({}).page).toBe(1);
  });

  it("accepts only the offered report ranges", () => {
    expect(rangeSchema.parse("7")).toBe(7);
    expect(rangeSchema.parse("365")).toBe(30);
    expect(rangeSchema.parse(undefined)).toBe(30);
  });

  it("formats integer cents as dollars", () => {
    expect(formatCents(123456)).toBe("$1,234.56");
    expect(formatCents(0)).toBe("$0.00");
  });
});
