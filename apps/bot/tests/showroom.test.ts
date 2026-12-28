import { createClient } from "@supabase/supabase-js";
import type { Database } from "../../../packages/shared/src/db.types.js";
import { expect, test, vi } from "vitest";
import { showroom } from "../src/services/showroom.js";
import { ist } from "../src/utils/dates.js";
import { readFileSync } from "node:fs";

function service() {
  const request = vi.fn<typeof fetch>(
    async () => new Response(null, { status: 204 }),
  );
  const db = showroom(
    createClient<Database>("https://example.invalid", "dummy", {
      global: { fetch: request },
      auth: { persistSession: false, autoRefreshToken: false },
    }),
  );
  const body = (n: number) =>
    JSON.parse(String(request.mock.calls[n][1]?.body));
  const url = (n: number) => new URL(String(request.mock.calls[n][0]));
  return { db, request, body, url };
}
test("booking requires a returned RPC identifier, handles races and distinguishes duplicate bikes", async () => {
  const { db, request, body, url } = service();
  request
    .mockResolvedValueOnce(Response.json("booking"))
    .mockResolvedValueOnce(
      Response.json({ message: "SLOT_FULL", code: "P0001" }, { status: 400 }),
    )
    .mockResolvedValueOnce(
      Response.json({ message: "duplicate", code: "23505" }, { status: 409 }),
    );
  const book = async () => await db.book("customer", "bike", "slot", "repair");
  expect(await book()).toBe("booked");
  expect(url(0).pathname).toBe("/rest/v1/rpc/book_service_slot");
  expect(body(0)).toEqual({
    p_customer_id: "customer",
    p_vehicle_id: "bike",
    p_slot_id: "slot",
    p_service_type: "repair",
  });
  expect(await book()).toBe("unavailable");
  expect(await book()).toBe("already");
  await expect(book()).rejects.toThrow("Missing booking");
});
test("staff records link to the current customer, active lead and media", async () => {
  const { db, request, body, url } = service();
  request
    .mockResolvedValueOnce(
      Response.json([
        {
          id: "lead",
          interested_model_id: "bike",
          interested_variant_id: "variant",
        },
      ]),
    )
    .mockResolvedValueOnce(Response.json({ id: "lead" }));
  await db.lead("customer", { interested_model_id: "bike" });
  expect(body(1).interested_variant_id).toBe("variant");
  expect(url(0).searchParams.get("customer_id")).toBe("eq.customer");
  await db.part("customer", "part", "model", "photo");
  expect(url(2).pathname).toBe("/rest/v1/parts_enquiries");
  expect(body(2)).toEqual({
    customer_id: "customer",
    part_name: "part",
    bike_model_text: "model",
    photo_media_id: "photo",
  });
});
test("only active offers for selected bike and IST date are included", async () => {
  const { request, db, url } = service();
  request.mockResolvedValueOnce(
    Response.json([
      { model_id: "other" },
      { model_id: null, variant_id: null },
      { variant_id: "different" },
      { model_id: "m", variant_id: "v" },
    ]),
  );
  expect(await db.offers("m", "v")).toHaveLength(2);
  const p = url(0).searchParams;
  expect(p.get("is_active")).toBe("eq.true");
  expect(p.get("valid_from")).toBe("lte." + ist().date);
  expect(p.get("valid_to")).toBe("gte." + ist().date);
  expect(ist(new Date("2026-01-01T18:30:00Z"))).toEqual({
    date: "2026-01-02",
    time: "00:00:00",
  });
});
test("ride requests use configured times and exclude holidays", async () => {
  const { db, request } = service();
  const settings = readFileSync("supabase/seed.sql", "utf8").match(
    /'test_ride_time_slots', '([^']+)'/,
  )?.[1];
  if (!settings) throw Error("Missing test times");
  const times: string[] = JSON.parse(settings);
  request
    .mockResolvedValueOnce(Response.json([{ value: times }]))
    .mockResolvedValueOnce(Response.json([{ holiday_date: ist().date }]));
  const rides = await db.rides();
  expect(rides.length).toBeGreaterThan(0);
  expect(
    rides.every((r) => r.date > ist().date && times.includes(r.time)),
  ).toBe(true);
});
