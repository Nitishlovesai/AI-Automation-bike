import { readFileSync } from "node:fs";
import { vi } from "vitest";
import type { Showroom } from "../src/services/showroom.js";
export function mockShowroom() {
  return {
    models: vi.fn<Showroom["models"]>(async () => []),
    variants: vi.fn<Showroom["variants"]>(async () => []),
    offers: vi.fn<Showroom["offers"]>(async () => []),
    lead: vi.fn<Showroom["lead"]>(async () => "lead"),
    rides: vi.fn<Showroom["rides"]>(async () => []),
    ride: vi.fn<Showroom["ride"]>(async () => true),
    vehicles: vi.fn<Showroom["vehicles"]>(async () => []),
    slots: vi.fn<Showroom["slots"]>(async () => []),
    book: vi.fn<Showroom["book"]>(async () => "booked"),
    status: vi.fn<Showroom["status"]>(async () => null),
    part: vi.fn<Showroom["part"]>(),
    faqs: vi.fn<Showroom["faqs"]>(async () => []),
    history: vi.fn<Showroom["history"]>(async () => []),
  } satisfies Showroom;
}
import type { Context, InboundMessage } from "../src/whatsapp/types.js";
import type { MessageStore } from "../src/services/messages.js";
const fixture = readFileSync("supabase/seed.sql", "utf8").match(
  /inbound tests: (91\d{10})/,
)?.[1];
if (!fixture) throw Error("Missing seed phone");
export const phone = fixture;
export const config = {
  WHATSAPP_TOKEN: "test",
  WHATSAPP_PHONE_NUMBER_ID: "123",
  WHATSAPP_VERIFY_TOKEN: "verify",
  WHATSAPP_APP_SECRET: "test",
  WHATSAPP_GRAPH_VERSION: "v1.0",
  PORT: 3000,
};
export function incoming(body: string): InboundMessage {
  return {
    phone,
    body,
    id: "in",
    type: "text",
    receivedAt: new Date().toISOString(),
  };
}
export function mockStore() {
  const state: Context = {
    customer: {
      phone,
      id: "customer",
      preferred_language: "en",
      opted_in: false,
      opted_out_at: null,
      last_inbound_at: new Date().toISOString(),
      is_active: true,
      deleted_at: null,
    },
    conversation: { id: "conversation", bot_paused: false },
  };
  const store = {
    context: vi.fn(async () => state),
    receive: vi.fn<MessageStore["receive"]>(async () => state.customer.id),
    optOut: vi.fn(async () => {
      if (state.customer.opted_out_at) return null;
      state.customer.opted_out_at = new Date().toISOString();
      state.customer.opted_in = false;
      return state.customer.opted_out_at;
    }),
    language: vi.fn<MessageStore["language"]>(),
    pause: vi.fn(async () => {
      state.conversation.bot_paused = true;
    }),
    session: vi.fn<MessageStore["session"]>(async () => ({
      flow: null,
      step: null,
      data: {},
    })),
    saveSession: vi.fn<MessageStore["saveSession"]>(),
    pending: vi.fn<MessageStore["pending"]>(async () => "pending"),
    finish: vi.fn<MessageStore["finish"]>(),
    delivery: vi.fn<MessageStore["delivery"]>(),
  } satisfies MessageStore;
  return { store, state };
}
