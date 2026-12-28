import { afterEach, expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { agent, tools } from "../src/ai/agent.js";
import { chat, type Chat } from "../src/ai/llm.js";
import { EMPTY, input } from "../src/flows/common.js";
import { showroom } from "../src/services/showroom.js";
import type { Database } from "../../../packages/shared/src/db.types.js";
import { incoming, mockShowroom, phone } from "./fixtures.js";
import { TEXT } from "../src/i18n/index.js";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const seed = readFileSync("supabase/seed.sql", "utf8");
const question = seed.match(/'(SAMPLE: What [^']+)'/)?.[1] ?? "";
const answer = seed.match(/'(SAMPLE answer: see [^']+)'/)?.[1] ?? "";
function setup() {
  const db = mockShowroom();
  db.models.mockResolvedValue([
    { id: "a", name: "a", specs: { feature: true, stock: false } },
    { id: "b", name: "b", specs: {} },
  ]);
  db.variants.mockResolvedValue([
    {
      id: "v",
      model_id: "a",
      variant_name: "v",
      ex_showroom_price_inr: null,
      approx_on_road_price_inr: null,
      colors: [],
    },
  ]);
  db.vehicles.mockResolvedValue([
    { id: "owned", registration: null, model: "a" },
  ]);
  db.status.mockResolvedValue("ready");
  db.faqs.mockResolvedValue([{ question, answer }]);
  const x = input(db, "customer", incoming(question), "en", EMPTY);
  function call(
    name: string,
    args: Record<string, unknown> = {},
  ): Awaited<ReturnType<Chat>> {
    return {
      content: { role: "model", parts: [{ functionCall: { name, args } }] },
      call: { name, args },
    };
  }
  return {
    db,
    x,
    call,
    run: async (name: string, args: Record<string, unknown> = {}) =>
      await agent(x, async () => call(name, args)),
  };
}
test("AI tools never accept a customer identifier or unexpected arguments", async () => {
  const { run } = setup();
  for (const tool of tools)
    await expect(
      run(tool.declaration.name, { customer_id: "another" }),
    ).rejects.toThrow();
  await expect(run("book_service_slot")).rejects.toThrow();
  await expect(run("startFlow", { flow: "pickup" })).rejects.toThrow();
});
test("uses catalog lookup and verified price, comparisons exclude stock", async () => {
  const { db, call, run, x } = setup();
  const invoke = vi
    .fn<Chat>()
    .mockResolvedValueOnce(call("getBikeModels"))
    .mockResolvedValueOnce(call("getBikePrice", { model: "a", variant: "v" }));
  expect((await agent(x, invoke)).body).toContain(TEXT.en.disclaimer);
  expect(invoke).toHaveBeenCalledTimes(2);
  expect(db.offers).toHaveBeenCalledWith("a", "v");
  expect((await run("compareBikes", { ids: ["a", "b"] })).body).not.toContain(
    "stock",
  );
  await expect(
    run("getBikePrice", { model: "unknown", variant: "v" }),
  ).rejects.toThrow();
});
test("lookup tools are scoped to the customer and cannot commit bookings", async () => {
  const { db, run } = setup();
  expect((await run("getFreeServiceSlots")).body).toBe(TEXT.en.empty);
  expect((await run("getCustomerVehicles")).body).toBe("a");
  expect((await run("getServiceStatus")).body).toContain(TEXT.en.ready);
  expect(db.status).toHaveBeenCalledWith("customer", "owned");
  expect((await run("startFlow", { flow: "service" })).session.step).toBe(
    "vehicle",
  );
  expect(db.book).not.toHaveBeenCalled();
  expect((await run("createLead")).session.step).toBe("model");
  expect(db.lead).toHaveBeenCalledWith("customer");
  expect((await run("requestHandover", { reason: "bot_failure" })).pause).toBe(
    "bot_failure",
  );
});
test("FAQ answers are bound to active rows, history is short and masked", async () => {
  const { db, x, run, call } = setup();
  db.history.mockResolvedValue(
    Array.from({ length: 12 }, (_, index) => ({
      direction: "in",
      body: index === 0 ? "excluded" : phone,
    })),
  );
  const invoke = vi
    .fn<Chat>()
    .mockResolvedValue(call("answerFaq", { index: 0 }));
  expect((await agent(x, invoke)).body).toBe(answer);
  const context = JSON.stringify(invoke.mock.calls[0][1]);
  expect(context).not.toContain(phone);
  expect(context).not.toContain("excluded");
  await expect(run("answerFaq", { index: 9 })).rejects.toThrow();
  await expect(
    run("answerFaq", { index: 0, translation: "stock" }),
  ).rejects.toThrow();
  await expect(
    agent({ ...x, lang: "hi" }, async () =>
      call("answerFaq", { index: 0, translation: "123" }),
    ),
  ).rejects.toThrow();
});
test("stops at three tool rounds", async () => {
  const { x, call } = setup();
  const invoke = vi.fn<Chat>().mockResolvedValue(call("getBikeModels"));
  await expect(agent(x, invoke)).rejects.toThrow("limit");
  expect(invoke).toHaveBeenCalledTimes(3);
});
test("Gemini transport enforces a timeout and rejects unstructured model replies", async () => {
  vi.stubEnv("LLM_PROVIDER", "gemini");
  vi.stubEnv("LLM_MODEL", "gemini-test");
  vi.stubEnv("LLM_API_KEY", "dummy");
  const request = vi.fn<typeof fetch>(async () =>
    Response.json({
      candidates: [
        { content: { role: "model", parts: [{ text: "untrusted" }] } },
      ],
    }),
  );
  vi.stubGlobal("fetch", request);
  await expect(chat("", [], [])).rejects.toThrow("Expected one");
  expect(request.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
  expect(
    JSON.parse(String(request.mock.calls[0][1]?.body)).generationConfig
      .temperature,
  ).toBeLessThanOrEqual(0.3);
  request.mockResolvedValueOnce(
    Response.json({
      candidates: [
        {
          content: {
            role: "model",
            parts: [{ functionCall: { name: "getBikeModels", args: {} } }],
          },
        },
      ],
    }),
  );
  expect((await chat("", [], [])).call.name).toBe("getBikeModels");
});
test("FAQ cache refreshes after ten minutes", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const request = vi.fn<typeof fetch>(async () =>
    Response.json([{ question, answer }]),
  );
  const db = showroom(
    createClient<Database>("https://example.invalid", "dummy", {
      global: { fetch: request },
      auth: { persistSession: false, autoRefreshToken: false },
    }),
  );
  await db.faqs();
  await db.faqs();
  expect(request).toHaveBeenCalledOnce();
  vi.setSystemTime(Date.now() + 600001);
  await db.faqs();
  expect(request).toHaveBeenCalledTimes(2);
});
