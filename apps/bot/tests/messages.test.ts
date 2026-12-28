import { createClient } from "@supabase/supabase-js";
import type { Database } from "../../../packages/shared/src/db.types.js";
import { test, expect, vi } from "vitest";
import { messageStore } from "../src/services/messages.js";
import { incoming, phone } from "./fixtures.js";

function mockDb() {
  const request = vi.fn<typeof fetch>(
    async () => new Response(null, { status: 204 }),
  );
  const db = createClient<Database>("https://example.invalid", "test-key", {
    global: { fetch: request },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return { store: messageStore(db), request };
}

test("Supabase receives original timestamp, normalized phone and message id in a single intake RPC", async () => {
  const { store, request } = mockDb();
  request
    .mockResolvedValueOnce(Response.json("message-id"))
    .mockResolvedValueOnce(Response.json({ customer_id: "customer-id" }))
    .mockResolvedValueOnce(Response.json(null));
  const message = incoming("Hello");
  expect(await store.receive(message)).toBe("customer-id");
  expect(await store.receive(message)).toBeNull();
  expect(request).toHaveBeenCalledTimes(3);
  expect(String(request.mock.calls[0][0])).toContain(
    "/rpc/accept_inbound_message",
  );
  expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toMatchObject({
    p_received_at: message.receivedAt,
    p_phone: phone,
    p_wa_message_id: message.id,
    p_type: "text",
  });
});

test("stale session is reset, live session is preserved", async () => {
  const { store, request } = mockDb();
  const flow = { flow: "active", step: "first", data: {} };
  request.mockResolvedValueOnce(
    Response.json([{ ...flow, updated_at: new Date().toISOString() }]),
  );
  expect(await store.session("customer-id")).toEqual(flow);
  expect(request).toHaveBeenCalledOnce();
  request.mockResolvedValueOnce(
    Response.json([{ ...flow, updated_at: new Date(0).toISOString() }]),
  );
  expect(await store.session("customer-id")).toEqual({
    flow: null,
    step: null,
    data: {},
  });
  expect(JSON.parse(String(request.mock.calls[2][1]?.body))).toEqual({
    customer_id: "customer-id",
    flow: null,
    step: null,
    data: {},
  });
});
test("opt-out and status updates use conditional writes", async () => {
  const { store, request } = mockDb();
  const now = new Date().toISOString();
  request.mockResolvedValueOnce(Response.json({ opted_out_at: now }));
  expect(await store.optOut("customer-id", "en")).toBe(now);
  expect(String(request.mock.calls[0][0])).toContain("opted_out_at=is.null");
  expect(JSON.parse(String(request.mock.calls[0][1]?.body)).opted_in).toBe(
    false,
  );
  await store.delivery("msg", "read");
  await store.delivery("msg", "delivered");
  await store.delivery("msg", "sent");
  expect(request).toHaveBeenCalledTimes(3);
  const filter = new URL(String(request.mock.calls[2][0])).searchParams;
  expect(filter.get("wa_status")).toBe("in.(sent)");
  expect(filter.get("direction")).toBe("eq.out");
  expect(filter.get("wa_message_id")).toBe("eq.msg");
});
