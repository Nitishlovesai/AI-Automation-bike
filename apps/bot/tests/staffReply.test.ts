import { test, vi, expect } from "vitest";
import express from "express";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { staffReply } from "../src/routes/staffReply.js";
import { whatsappClient } from "../src/whatsapp/client.js";
import { mockStore, config } from "./fixtures.js";
test("only paused, reachable conversations can receive a staff reply and the author is recorded", async () => {
  const { store, state } = mockStore();
  const staff = randomUUID();
  const request = vi.fn<typeof fetch>(async () =>
    Response.json({ messages: [{ id: "out" }] }),
  );
  const client = whatsappClient(config, store, request);
  const send = async () =>
    await client.sendStaffReply("customer", staff, "Hello");
  expect(await send()).toBe(false);
  state.conversation.bot_paused = true;
  expect(await send()).toBe(true);
  expect(store.pending).toHaveBeenCalledWith(
    "customer",
    "conversation",
    expect.objectContaining({ body: "Hello" }),
    staff,
  );
  state.customer.opted_out_at = new Date().toISOString();
  expect(await send()).toBe(false);
  state.customer.opted_out_at = null;
  state.customer.last_inbound_at = new Date(0).toISOString();
  expect(await send()).toBe(false);
  expect(request).toHaveBeenCalledOnce();
});
test("staff route rejects missing auth, inactive staff and spoofed authors", async () => {
  const conversation = randomUUID(),
    staffId = randomUUID(),
    customerId = randomUUID();
  const sendStaffReply = vi.fn(async () => true);
  const app = express();
  app.post(
    "/staff/reply",
    express.json(),
    staffReply(
      async (token, id) =>
        id === conversation && token === "valid"
          ? { customerId, staffId }
          : null,
      { sendStaffReply },
    ),
  );
  const listener = app.listen(0, "127.0.0.1");
  try {
    await once(listener, "listening");
    const address = listener.address();
    if (!address || typeof address === "string") throw Error("No address");
    const port = address.port;
    async function submit(auth: string, extra: object = {}) {
      return (
        await fetch("http://127.0.0.1:" + port + "/staff/reply", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: auth },
          body: JSON.stringify({ conversation, text: "hello", ...extra }),
        })
      ).status;
    }
    expect(await submit("")).toBe(401);
    expect(await submit("Bearer inactive")).toBe(403);
    expect(await submit("Bearer valid", { staffId })).toBe(400);
    expect(await submit("Bearer valid")).toBe(200);
    expect(sendStaffReply).toHaveBeenCalledExactlyOnceWith(
      customerId,
      staffId,
      "hello",
    );
  } finally {
    listener.close();
    listener.closeAllConnections();
  }
});
