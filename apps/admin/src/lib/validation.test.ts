import { test, expect, vi } from "vitest";
import { botURL } from "./config/env";
test("only the verified showroom domain gets HTTPS repair", () => {
  const host = "ai-automation-bike-production.up.railway.app";
  try {
    vi.stubEnv("NETLIFY", "true");
    for (const value of [
      host,
      "http://" + host + "/",
      "https://" + host,
      "https://" + host + "/webhook",
      'BOT_URL="http://' + host + '/health"',
      "https://" + host + "/staff/reply",
    ]) {
      vi.stubEnv("BOT_URL", value);
      expect(botURL()).toEqual({ origin: "https://" + host });
    }
    for (const value of [
      "http://" + host + ".example.org",
      "https://" + host + "@example.org",
      "https://" + host + "?token=test",
      "http://" + host + "/other",
      "http://example.org",
      "https://" + host + "/other",
    ]) {
      vi.stubEnv("BOT_URL", value);
      expect(botURL()).toHaveProperty("error");
    }
  } finally {
    vi.unstubAllEnvs();
  }
});
test("admin checks the bot origin before forwarding any staff credentials", () => {
  try {
    vi.stubEnv("NETLIFY", "true");
    for (const value of [
      "",
      "http://localhost:3100",
      "https://bot.example.org/webhook",
      "https://user@bot.example.org",
    ]) {
      vi.stubEnv("BOT_URL", value);
      expect(botURL()).toHaveProperty("error");
    }
    vi.stubEnv("BOT_URL", "https://bot.example.org/");
    expect(botURL()).toEqual({ origin: "https://bot.example.org" });
  } finally {
    vi.unstubAllEnvs();
  }
});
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
