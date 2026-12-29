import { createHmac } from "node:crypto";
import { once } from "node:events";
import express from "express";
import { test, expect, vi } from "vitest";
import { webhook } from "../src/routes/webhook.js";
import { health } from "../src/routes/health.js";
import { parseWebhook } from "../src/whatsapp/parse.js";
import { config, phone } from "./fixtures.js";

const message = {
  id: "a",
  from: phone,
  timestamp: "1700000000",
  type: "text",
  text: { body: "hello" },
};
function payload(messages: unknown[], number = "123") {
  return {
    object: "whatsapp_business_account",
    entry: [
      {
        changes: [
          {
            field: "messages",
            value: {
              metadata: { phone_number_id: number },
              messages,
              statuses: [{ id: "out", status: "read" }],
            },
          },
        ],
      },
    ],
  };
}
test("parses signed-account events independently, preserving interactive IDs and photo references", () => {
  const data = payload([
    { ...message, from: "bad" },
    {
      ...message,
      type: "interactive",
      interactive: {
        type: "button_reply",
        button_reply: { id: "id1", title: "Talk" },
      },
    },
    {
      ...message,
      type: "interactive",
      interactive: {
        type: "list_reply",
        list_reply: { id: "id2", title: "List" },
      },
    },
    { ...message, type: "image", image: { id: "media", caption: "photo" } },
    { ...message, type: "button", button: { text: "Yes", payload: "action" } },
    { ...message, type: "audio" },
  ]);
  expect(parseWebhook(data, "123")).toMatchObject({
    invalid: 1,
    events: [
      { message: { type: "button", replyId: "id1" } },
      { message: { type: "list", replyId: "id2" } },
      { message: { type: "image", mediaId: "media", body: "photo" } },
      { message: { type: "button", replyId: "action" } },
      { message: { type: "other" } },
      { id: "out", status: "read" },
    ],
  });
  expect(parseWebhook(data, "999").events).toHaveLength(0);
});

test("distinguishes status-only events, wrong destinations and invalid senders", () => {
  expect(parseWebhook(payload([]), "123")).toMatchObject({
    inbound: 0,
    statuses: 1,
    numberMismatch: 0,
    invalid: 0,
  });
  expect(parseWebhook(payload([message]), "999")).toMatchObject({
    inbound: 0,
    statuses: 0,
    numberMismatch: 1,
    events: [],
  });
  expect(
    parseWebhook(payload([message, { ...message, from: "bad" }]), "123"),
  ).toMatchObject({
    inbound: 1,
    statuses: 1,
    invalid: 1,
  });
});

test("keeps failed delivery codes without forwarding private error details", () => {
  const data = payload([]);
  const statuses: unknown[] = data.entry[0].changes[0].value.statuses;
  const failed = { id: "out", status: "failed" };
  statuses.splice(
    0,
    1,
    { ...failed, errors: [{ code: 131026, message: phone }] },
    failed,
    { ...failed, errors: [{ code: phone }] },
  );
  expect(parseWebhook(data, "123").events).toEqual([
    { ...failed, metaCode: 131026 },
    failed,
    failed,
  ]);
  expect(parseWebhook(data, "999").events).toEqual([]);
});

test("verifies exact bytes, acknowledges before completion and preserves same-phone order", async () => {
  let release = () => {};
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  const seen: string[] = [];
  const app = express();
  app.get("/health", health);
  app.use(
    "/webhook",
    webhook(config, async (event) => {
      if ("message" in event) {
        seen.push(event.message.id);
        await blocked;
      }
    }),
  );
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw Error("No address");
    const url = "http://127.0.0.1:" + address.port;
    expect(await (await fetch(url + "/health")).json()).toEqual({ ok: true });
    const verify =
      url + "/webhook?hub.mode=subscribe&hub.challenge=00123&hub.verify_token=";
    expect(await (await fetch(verify + "verify")).text()).toBe("00123");
    expect((await fetch(verify + "wrong")).status).toBe(403);
    const body = JSON.stringify(
      payload([message, { ...message, id: "b" }]),
      null,
      2,
    );
    const signature =
      "sha256=" +
      createHmac("sha256", config.WHATSAPP_APP_SECRET)
        .update(body)
        .digest("hex");
    async function post(content: string, sig: string) {
      return await fetch(url + "/webhook", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "X-Hub-Signature-256": sig,
        },
        body: content,
        signal: AbortSignal.timeout(2000),
      });
    }
    expect((await post(body, "")).status).toBe(401);
    expect((await post(body + " ", signature)).status).toBe(401);
    expect(seen).toEqual([]);
    expect((await post(body, signature)).status).toBe(200);
    await vi.waitFor(() => expect(seen).toEqual(["a"]));
    release();
    await vi.waitFor(() => expect(seen).toEqual(["a", "b"]));
  } finally {
    release();
    server.close();
    server.closeAllConnections();
  }
});
