import { test, expect } from "vitest";
import { randomUUID } from "node:crypto";
import {
  leadInput,
  saleInput,
  bookingInput,
  deliveryInput,
  messageInput,
} from "./validation";
const id = randomUUID();
test("lost needs a reason and won requires sale details", () => {
  expect(leadInput.safeParse({ id, status: "lost", reason: "" }).success).toBe(
    false,
  );
  expect(
    leadInput.safeParse({ id, status: "lost", reason: "price" }).success,
  ).toBe(true);
  expect(leadInput.safeParse({ id, status: "won" }).success).toBe(false);
  expect(
    saleInput.safeParse({ id, date: "2026-02-30", chassis: " ", variant: id })
      .success,
  ).toBe(false);
});
test("delivery and cancellation cannot bypass booking procedures", () => {
  for (const status of ["delivered", "cancelled"])
    expect(bookingInput.safeParse({ id, status }).success).toBe(false);
  expect(bookingInput.safeParse({ id, status: "ready" }).success).toBe(true);
  expect(deliveryInput.safeParse({ id, km: "" }).success).toBe(false);
  expect(deliveryInput.safeParse({ id, km: "-1" }).success).toBe(false);
  expect(deliveryInput.parse({ id, km: "0" }).km).toBe(0);
});
test("rejects empty or oversize messages", () => {
  expect(messageInput.safeParse({ id, text: "    " }).success).toBe(false);
  expect(messageInput.safeParse({ id, text: "x".repeat(4097) }).success).toBe(
    false,
  );
});
