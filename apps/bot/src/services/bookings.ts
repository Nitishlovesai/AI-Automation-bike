import { z } from "zod";
import type { createBotClient } from "../db/supabase.js";
import type { Database } from "../../../../packages/shared/src/db.types.js";
import { ist } from "../utils/dates.js";
import { leadService } from "./leads.js";

type ServiceType = Database["public"]["Enums"]["service_type"];
export function bookings(db: ReturnType<typeof createBotClient>) {
  const lead = leadService(db);
  async function setting(key: string) {
    const { data } = await db
      .from("app_settings")
      .select("value")
      .eq("key", key)
      .maybeSingle()
      .throwOnError();
    return data?.value;
  }
  async function holidays() {
    const { data } = await db
      .from("showroom_holidays")
      .select("holiday_date")
      .gte("holiday_date", ist().date)
      .throwOnError();
    return new Set(data.map((h) => h.holiday_date));
  }
  async function rides() {
    const result = z
      .array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/))
      .safeParse(await setting("test_ride_time_slots"));
    if (!result.success) return [];
    const closed = await holidays();
    const { date, time } = ist();
    const choices: { date: string; time: string }[] = [];
    // A rolling week of requests, never a promise of test-ride availability.
    for (let offset = 0; offset < 7; offset++) {
      const day = new Date(date + "T00:00:00Z");
      day.setUTCDate(day.getUTCDate() + offset);
      const key = day.toISOString().slice(0, 10);
      if (closed.has(key)) continue;
      for (const slot of [...new Set(result.data)].sort())
        if (key !== date || slot > time)
          choices.push({ date: key, time: slot });
    }
    return choices;
  }
  return {
    rides,
    async ride(
      customer_id: string,
      model_id: string,
      ride_date: string,
      time_slot: string,
    ) {
      if (
        !(await rides()).some(
          (r) => r.date === ride_date && r.time === time_slot,
        )
      )
        return false;
      await db
        .from("bike_models")
        .select("id")
        .eq("id", model_id)
        .eq("is_active", true)
        .is("deleted_at", null)
        .single()
        .throwOnError();
      const lead_id = await lead(customer_id, {
        interested_model_id: model_id,
        interested_variant_id: null,
      });
      const { data } = await db
        .from("test_rides")
        .select("id")
        .eq("customer_id", customer_id)
        .eq("model_id", model_id)
        .eq("ride_date", ride_date)
        .eq("time_slot", time_slot)
        .in("status", ["requested", "confirmed"])
        .limit(1)
        .throwOnError();
      if (!data.length)
        await db
          .from("test_rides")
          .insert({
            customer_id,
            model_id,
            ride_date,
            time_slot,
            lead_id,
            status: "requested",
          })
          .throwOnError();
      return true;
    },
    async vehicles(customer: string) {
      const { data } = await db
        .from("customer_vehicles")
        .select(
          "id,registration_no,model_name_text,variant:bike_variants(model:bike_models(name))",
        )
        .eq("customer_id", customer)
        .eq("is_active", true)
        .order("id")
        .throwOnError();
      return data.map((v) => ({
        id: v.id,
        registration: v.registration_no,
        model: v.model_name_text ?? v.variant?.model?.name,
      }));
    },
    async slots() {
      const days = z
        .number()
        .int()
        .min(1)
        .max(60)
        .safeParse(await setting("slot_generation_days"));
      if (days.success)
        await db
          .rpc("generate_service_slots", { p_days: days.data })
          .throwOnError();
      const { date, time } = ist();
      const closed = await holidays();
      const { data } = await db
        .from("service_slots")
        .select("id,slot_date,start_time,booked_count,capacity")
        .gte("slot_date", date)
        .order("slot_date")
        .order("start_time")
        .throwOnError();
      return data.filter(
        (s) =>
          !closed.has(s.slot_date) &&
          s.booked_count < s.capacity &&
          (s.slot_date > date || s.start_time > time),
      );
    },
    async book(
      customer: string,
      vehicle: string,
      slot: string,
      kind: ServiceType,
    ) {
      const { data, error } = await db.rpc("book_service_slot", {
        p_customer_id: customer,
        p_vehicle_id: vehicle,
        p_slot_id: slot,
        p_service_type: kind,
      });
      if (!error && data) return "booked";
      if (!error) throw Error("Missing booking confirmation");
      if (error.code === "23505") return "already";
      if (
        [
          "SLOT_FULL",
          "SLOT_NOT_FOUND",
          "SLOT_IN_PAST",
          "SLOT_ON_HOLIDAY",
        ].includes(error.message)
      )
        return "unavailable";
      throw Error("Booking failed");
    },
    async status(customer: string, vehicle: string) {
      const { data } = await db
        .from("service_bookings")
        .select("status")
        .eq("customer_id", customer)
        .eq("vehicle_id", vehicle)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()
        .throwOnError();
      return data?.status ?? null;
    },
  };
}
