import { expect, test, vi } from "vitest";
import {
  graphTransport,
  whatsappClient,
  insideWindow,
} from "../src/whatsapp/client.js";
import { inboundHandler } from "../src/handlers/inbound.js";
import { sessionExpired } from "../src/services/messages.js";
import { detectLanguage } from "../src/utils/language.js";
import { createLimiter } from "../src/utils/rateLimit.js";
import { TEXT } from "../src/i18n/index.js";
import { logger } from "../src/utils/logger.js";
import {
  config,
  incoming,
  mockStore,
  mockShowroom,
  phone,
} from "./fixtures.js";

test("a Graph HTTP error proves connectivity without sending a token or falling back", async () => {
  const primary = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 400 }))
    .mockRejectedValueOnce(Error("lost connection"));
  const alternate = vi.fn<typeof fetch>();
  const transport = graphTransport(primary, alternate);
  const { store } = mockStore();
  await expect(
    whatsappClient(config, store, transport).sendText("customer", "Hi"),
  ).rejects.toThrow("lost connection");
  expect(primary.mock.calls[0]).toEqual([
    "https://graph.facebook.com/",
    { method: "GET", redirect: "manual", signal: expect.any(AbortSignal) },
  ]);
  expect(primary).toHaveBeenCalledTimes(2);
  expect(alternate).not.toHaveBeenCalled();
});

test("selects IPv4 after a failed anonymous probe and sends once", async () => {
  const primary = vi.fn<typeof fetch>().mockRejectedValue(
    new TypeError("fetch failed", {
      cause: new AggregateError([{ code: "ENETUNREACH", message: phone }]),
    }),
  );
  const alternate = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 400 }))
    .mockResolvedValueOnce(Response.json({ messages: [{ id: "out" }] }));
  const { store } = mockStore();
  const log = vi.spyOn(logger, "warn").mockImplementation(() => {});
  try {
    expect(
      await whatsappClient(
        config,
        store,
        graphTransport(primary, alternate),
      ).sendText("customer", "Hi"),
    ).toBe(true);
    expect(primary).toHaveBeenCalledOnce();
    expect(alternate.mock.calls.map(([, o]) => o?.method)).toEqual([
      "GET",
      "POST",
    ]);
    expect(alternate.mock.calls[0][1]?.headers).toBeUndefined();
    expect(log.mock.calls).toEqual([
      [
        { route: "default", networkCode: "ENETUNREACH", timeout: false },
        "WhatsApp Graph check failed",
      ],
    ]);
  } finally {
    log.mockRestore();
  }
});

function setup() {
  const { state, store } = mockStore();
  const request = vi.fn<typeof fetch>(async () =>
    Response.json({ messages: [{ id: "out" }] }),
  );
  const wait = vi.fn<(ms: number) => Promise<void>>(async () => {});
  const client = whatsappClient(config, store, request, wait);
  return {
    client,
    store,
    state,
    request,
    wait,
    handle: inboundHandler(store, client, mockShowroom()),
  };
}

test("receive failures log the stage and database code without customer data", async () => {
  const { handle, store, request } = setup();
  const log = vi.spyOn(logger, "error").mockImplementation(() => {});
  try {
    vi.mocked(store.receive).mockRejectedValueOnce({
      code: "42501",
      details: phone,
    });
    await handle(incoming("Hi"));
    expect(log.mock.calls).toEqual([
      [{ stage: "receive", dbCode: "42501" }, "Inbound processing failed"],
    ]);
    expect(request).not.toHaveBeenCalled();
  } finally {
    log.mockRestore();
  }
});

test("session expires after 30 minutes, service window closes at 24h", () => {
  const start = new Date().toISOString();
  const at = Date.parse(start);
  expect(sessionExpired(start, at + 1800000)).toBe(false);
  expect(sessionExpired(start, at + 1800001)).toBe(true);
  expect(insideWindow(start, at + 86400000 - 1)).toBe(true);
  expect(insideWindow(start, at + 86400000)).toBe(false);
  expect(insideWindow(start, at - 1)).toBe(false);
  expect(insideWindow(null)).toBe(false);
});
test("language detection preserves the prior choice when text has no words", () => {
  expect(detectLanguage("I need help")).toBe("en");
  expect(detectLanguage("मदद चाहिए")).toBe("hi");
  expect(detectLanguage("price kya hai")).toBe("hinglish");
  expect(detectLanguage("👍", "hi")).toBe("hi");
});
test("sends a localized menu with a staff option, persists outbound and session", async () => {
  const { handle, store, request } = setup();
  await handle(incoming("मदद चाहिए"));
  expect(store.language).toHaveBeenCalledWith("customer", "hi");
  expect(store.pending).toHaveBeenCalledWith(
    "customer",
    "conversation",
    expect.objectContaining({ type: "list", body: TEXT.hi.menu }),
  );
  expect(request.mock.calls[0][0]).toBe(
    "https://graph.facebook.com/v1.0/123/messages",
  );
  expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toMatchObject({
    messaging_product: "whatsapp",
    to: phone,
    interactive: {
      action: {
        sections: [
          {
            rows: expect.arrayContaining([
              { id: "request_staff", title: TEXT.hi.staff },
            ]),
          },
        ],
      },
    },
  });
  expect(store.finish).toHaveBeenCalledWith("pending", "out");
  expect(store.saveSession).toHaveBeenCalledOnce();
});
test("rejects a pasted Bearer prefix before transmitting credentials", async () => {
  const { store, request } = setup();
  const client = whatsappClient(
    { ...config, WHATSAPP_TOKEN: "Bearer test" },
    store,
    request,
  );
  await expect(client.sendText("customer", "test")).rejects.toThrow(
    "Invalid WhatsApp token format",
  );
  expect(request).not.toHaveBeenCalled();
});

test("a rejected menu logs only safe codes and pauses without another send", async () => {
  const { handle, store, request } = setup();
  const log = vi.spyOn(logger, "warn").mockImplementation(() => {});
  try {
    request.mockResolvedValueOnce(
      Response.json({ error: { code: 190, message: phone } }, { status: 401 }),
    );
    await handle(incoming("Hi"));
    expect(log.mock.calls).toEqual([
      [{ httpStatus: 401, metaCode: 190 }, "WhatsApp rejected request"],
    ]);
    expect(request).toHaveBeenCalledTimes(1);
    expect(store.pause).toHaveBeenCalledWith("customer", "bot_failure");
  } finally {
    log.mockRestore();
  }
});

test("a network failure never logs the raw error or retries a possible send", async () => {
  const { handle, request } = setup();
  const log = vi.spyOn(logger, "warn").mockImplementation(() => {});
  try {
    request.mockRejectedValueOnce(
      new Error(phone, { cause: { code: "ECONNRESET" } }),
    );
    await handle(incoming("Hi"));
    expect(log.mock.calls).toEqual([
      [
        { timeout: false, networkCode: "ECONNRESET" },
        "WhatsApp transport failed",
      ],
    ]);
    expect(request).toHaveBeenCalledTimes(1);
  } finally {
    log.mockRestore();
  }
});

test("duplicates, paused and opted-out messages never trigger a reply", async () => {
  const { handle, state, store, request } = setup();
  store.receive.mockResolvedValueOnce(null);
  await handle(incoming("hello"));
  state.conversation.bot_paused = true;
  await handle(incoming("hello"));
  state.conversation.bot_paused = false;
  state.customer.opted_out_at = new Date().toISOString();
  await handle(incoming("hello"));
  expect(store.receive).toHaveBeenCalledTimes(3);
  expect(store.session).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
});
test.each(["STOP", "band karo", "बंद करो"])(
  "confirms %s once even when paused, never sends after opt-out",
  async (body) => {
    const { handle, state, store, request, client } = setup();
    state.conversation.bot_paused = true;
    await handle(incoming(body));
    await handle(incoming(body));
    state.conversation.bot_paused = false;
    await handle(incoming("hello"));
    expect(await client.sendText("customer", "hello")).toBe(false);
    expect(request).toHaveBeenCalledOnce();
    expect(store.pending.mock.calls[0][2].body).toBe(
      TEXT[detectLanguage(body)].stop,
    );
  },
);
test("closed window and unapproved templates are blocked", async () => {
  const { client, handle, state, request } = setup();
  state.customer.last_inbound_at = new Date(0).toISOString();
  expect(await client.sendText("customer", "test")).toBe(false);
  await expect(
    client.sendTemplate("customer", "unknown", "en", []),
  ).rejects.toThrow();
  await handle(incoming("STOP"));
  expect(state.customer.opted_out_at).toBeTruthy();
  expect(request).not.toHaveBeenCalled();
});
test.each([
  ["talk to human", "customer_request"],
  ["staff se baat", "customer_request"],
  ["complaint", "complaint"],
])("pauses on %s", async (body, reason) => {
  const { handle, store, request } = setup();
  await handle(incoming(body));
  await handle(incoming("hello"));
  expect(store.pause).toHaveBeenCalledWith("customer", reason);
  expect(request).toHaveBeenCalledOnce();
});
test("staff button and session failure trigger staff takeover", async () => {
  const { handle, store, state } = setup();
  await handle({
    ...incoming("Talk"),
    type: "button",
    replyId: "request_staff",
  });
  expect(store.pause).toHaveBeenCalledWith("customer", "customer_request");
  state.conversation.bot_paused = false;
  store.session.mockRejectedValueOnce(Error("test"));
  await handle(incoming("hello"));
  expect(store.pending.mock.calls[1][2].body).toBe(TEXT.en.fallback);
  expect(store.pause).toHaveBeenCalledWith("customer", "bot_failure");
});
test("only retries transient failures, checks consent again and records one send", async () => {
  const { client, store, request, wait, state } = setup();
  request
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  await client.sendText("customer", "ok");
  expect(wait.mock.calls).toEqual([[500], [1000]]);
  expect(store.pending).toHaveBeenCalledOnce();
  request.mockResolvedValueOnce(new Response(null, { status: 400 }));
  await expect(client.sendText("customer", "test")).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(4);
  expect(store.finish).toHaveBeenLastCalledWith("pending", null);
  request.mockResolvedValueOnce(new Response(null, { status: 500 }));
  wait.mockImplementationOnce(async () => {
    state.customer.opted_out_at = new Date().toISOString();
  });
  expect(await client.sendText("customer", "test")).toBe(false);
  expect(request).toHaveBeenCalledTimes(5);
});
test("stops after three retries and avoids an extra fallback on transport failure", async () => {
  const { handle, request, store } = setup();
  request.mockImplementation(async () => new Response(null, { status: 503 }));
  await handle(incoming("hello"));
  expect(request).toHaveBeenCalledTimes(4);
  expect(store.pause).toHaveBeenCalledWith("customer", "bot_failure");
});
test("interactive limits and mark-read request", async () => {
  const { client, request } = setup();
  const items = Array.from({ length: 11 }, (_, i) => ({
    id: String(i),
    title: String(i),
  }));
  await expect(
    client.sendButtons("customer", "ok", items.slice(0, 4)),
  ).rejects.toThrow();
  await expect(
    client.sendButtons("customer", "ok", [{ id: "1", title: "a".repeat(21) }]),
  ).rejects.toThrow();
  await expect(
    client.sendList("customer", "ok", "list", items),
  ).rejects.toThrow();
  await expect(
    client.sendList("customer", "ok", "list", [
      { id: "1", title: "a".repeat(25) },
    ]),
  ).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
  await client.sendList("customer", "ok", "list", items.slice(0, 10));
  await client.markRead("id");
  expect(JSON.parse(String(request.mock.calls[1][1]?.body))).toMatchObject({
    status: "read",
    message_id: "id",
  });
});
test("rate limits per phone, allows STOP through", async () => {
  const allow = createLimiter();
  for (let i = 0; i < 20; i++) expect(allow(phone, 0)).toBe(true);
  expect(allow(phone, 0)).toBe(false);
  expect(allow(phone, 60000)).toBe(true);
  const { handle, store, request } = setup();
  for (let i = 0; i < 21; i++) await handle(incoming("hello"));
  await handle(incoming("STOP"));
  expect(store.optOut).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledTimes(21);
});
