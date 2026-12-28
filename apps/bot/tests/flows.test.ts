import { readFileSync } from "node:fs";
import { expect, test, vi } from "vitest";
import { EMPTY, input } from "../src/flows/common.js";
import { route } from "../src/flows/mainMenu.js";
import { TEXT } from "../src/i18n/index.js";
import { incoming, mockShowroom } from "./fixtures.js";
import type { Language, InboundMessage } from "../src/whatsapp/types.js";
import { ist } from "../src/utils/dates.js";
const seed = readFileSync("supabase/seed.sql", "utf8");
const model = seed.match(/'([^']*SAMPLE Scooter [^']+)'/)?.[1] ?? "";
const prices = seed.match(/, (\d+), (\d+), now\(\)/);
const time = seed.match(/test_ride_time_slots', '\["(\d+:\d+)"/)?.[1] ?? "";
const day = ist().date;
const variant = {
  id: "v",
  model_id: "m",
  variant_name: "v",
  colors: [],
  ex_showroom_price_inr: Number(prices?.[1]),
  approx_on_road_price_inr: Number(prices?.[2]),
};
function setup(lang: Language = "en") {
  const db = mockShowroom();
  db.models.mockResolvedValue([{ id: "m", name: model, specs: {} }]);
  db.variants.mockResolvedValue([variant]);
  db.rides.mockResolvedValue([{ date: day, time }]);
  db.vehicles.mockResolvedValue([{ id: "vehicle", registration: null, model }]);
  db.slots.mockResolvedValue([
    {
      id: "slot",
      slot_date: day,
      start_time: time,
      booked_count: 0,
      capacity: 1,
    },
  ]);
  const agent = vi.fn(async () => {
    throw Error("Unexpected LLM");
  });
  let session = EMPTY;
  async function send(m: InboundMessage) {
    const result = await route(
      input(db, "customer", m, lang, session),
      session.flow,
      agent,
    );
    session = result.session;
    expect(result.choices.length).toBeLessThanOrEqual(result.list ? 10 : 3);
    for (const option of result.choices)
      expect(option.title.length).toBeLessThanOrEqual(result.list ? 24 : 20);
    return result;
  }
  const tap = (replyId: string) =>
    send({ ...incoming(""), type: "list", replyId });
  const say = (body: string) => send(incoming(body));
  return { db, agent, send, tap, say };
}
test.each(["en", "hi", "hinglish"] as const)(
  "localized menu, price, lead and test ride journey in %s",
  async (lang) => {
    const { db, say, tap, agent } = setup(lang);
    expect((await say("menu")).choices).toHaveLength(9);
    expect((await tap("start:bike")).session.step).toBe("model");
    expect((await tap("m")).session.step).toBe("variant");
    const price = await tap("v");
    expect(price.body).toContain("approx.");
    expect(price.body).toContain(TEXT[lang].disclaimer);
    expect(price.body).toContain(
      variant.ex_showroom_price_inr.toLocaleString("en-IN"),
    );
    expect(db.lead).toHaveBeenCalledWith("customer", {
      interested_model_id: "m",
      interested_variant_id: "v",
    });
    expect((await tap("start:ride")).session.step).toBe("model");
    expect((await tap("m")).session.step).toBe("date");
    expect((await tap(day)).session.step).toBe("time");
    await tap("invalid");
    expect(db.ride).not.toHaveBeenCalled();
    expect((await tap(time)).body).toContain(TEXT[lang].rideDone);
    expect(db.ride).toHaveBeenCalledWith("customer", "m", day, time);
    expect(agent).not.toHaveBeenCalled();
  },
);
test("paginates the catalog and never substitutes a price", async () => {
  const { db, tap } = setup();
  db.models.mockResolvedValue(
    Array.from({ length: 12 }, (_, i) => ({
      id: String(i),
      name: model,
      specs: {},
    })),
  );
  expect((await tap("start:bike")).choices).toHaveLength(10);
  expect((await tap("more")).choices[0].id).toBe("9");
  db.variants.mockResolvedValue([
    { ...variant, ex_showroom_price_inr: null, approx_on_road_price_inr: null },
  ]);
  await tap("9");
  expect((await tap("v")).body).toContain(TEXT.en.onRequest);
});
test.each(["booked", "already", "unavailable"] as const)(
  "service booking outcome %s",
  async (result) => {
    const { db, tap } = setup();
    db.book.mockResolvedValue(result);
    expect((await tap("start:service")).session.step).toBe("vehicle");
    await tap("another");
    expect(db.book).not.toHaveBeenCalled();
    expect((await tap("vehicle")).session.step).toBe("kind");
    expect((await tap("paid")).session.step).toBe("slot");
    expect((await tap("slot")).body).toContain(TEXT.en[result]);
    expect(db.book).toHaveBeenCalledWith("customer", "vehicle", "slot", "paid");
    await tap("slot");
    expect(db.book).toHaveBeenCalledOnce();
  },
);
test("status is scoped to owned bike and missing records give no guessed status", async () => {
  const { db, tap } = setup();
  await tap("start:status");
  expect((await tap("vehicle")).body).toBe(TEXT.en.empty);
  db.status.mockResolvedValue("ready");
  await tap("start:status");
  expect((await tap("vehicle")).body).toContain(TEXT.en.ready);
  expect(db.status).toHaveBeenCalledWith("customer", "vehicle");
  db.vehicles.mockResolvedValue([]);
  expect((await tap("start:service")).body).toBe(TEXT.en.empty);
});
test("parts with or without image", async () => {
  const { db, tap, say, send } = setup();
  await tap("start:parts");
  await say("part");
  await say(model);
  expect((await tap("skip")).body).toBe(TEXT.en.partDone);
  expect(db.part).toHaveBeenCalledWith("customer", "part", model, undefined);
  await send({ ...incoming(""), type: "image", mediaId: "media" });
  await say("part");
  await say(model);
  expect(db.part).toHaveBeenLastCalledWith("customer", "part", model, "media");
});
test("finance decline, payment and skip", async () => {
  const { db, say, tap } = setup();
  expect((await say("EMI milega")).session.step).toBe("interest");
  await tap("no");
  expect(db.lead).not.toHaveBeenCalled();
  await tap("start:finance");
  expect((await tap("yes")).session.step).toBe("down");
  expect((await say("unsure")).pause).toBe("finance");
  expect(db.lead).toHaveBeenCalledWith("customer", {
    finance_needed: true,
    finance_notes: "unsure",
  });
  await tap("start:finance");
  await tap("yes");
  expect((await tap("skip")).pause).toBe("finance");
});
test("exchange validates year and kilometres before staff takeover", async () => {
  const { db, say } = setup();
  await say("exchange");
  await say(model);
  expect((await say("9999")).session.step).toBe("year");
  const year = day.slice(0, 4);
  await say(year);
  expect((await say("-1")).session.step).toBe("km");
  expect(db.lead).not.toHaveBeenCalled();
  expect((await say("0")).pause).toBe("exchange");
  expect(db.lead).toHaveBeenCalledWith("customer", {
    exchange_needed: true,
    exchange_details: { model, year: Number(year), km: 0 },
  });
});
