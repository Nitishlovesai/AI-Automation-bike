"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/queries/access";
import { botURL } from "@/lib/config/env";
import {
  leadInput,
  saleInput,
  bookingInput,
  deliveryInput,
  jobInput,
  idInput,
  threadInput,
  messageInput,
} from "@/lib/validation";

async function write(path: string, operation: () => Promise<void>) {
  try {
    await operation();
  } catch {
    return "Could not save. Refresh and check your entry or permissions.";
  }
  revalidatePath(path);
  return "Saved";
}

export async function saveLead(form: FormData) {
  const { db } = await requireStaff("sales");
  const v = leadInput.safeParse(Object.fromEntries(form)).data;
  if (!v) return "Select a stage and give a reason for a lost lead.";
  return await write("/leads", async () => {
    await db
      .from("leads")
      .update({
        status: v.status,
        lost_reason: v.status === "lost" && v.reason ? v.reason : null,
      })
      .eq("id", v.id)
      .not("status", "in", "(won,lost)")
      .eq("is_active", true)
      .is("deleted_at", null)
      .select("id")
      .single()
      .throwOnError();
  });
}
export async function recordSale(form: FormData) {
  const { db } = await requireStaff("sales");
  const v = saleInput.safeParse(Object.fromEntries(form)).data;
  if (!v) return "Choose a variant and enter the chassis and sale date.";
  return await write("/leads", async () => {
    const { data } = await db
      .from("leads")
      .select("customer_id")
      .eq("id", v.id)
      .is("deleted_at", null)
      .eq("is_active", true)
      .not("status", "in", "(won,lost)")
      .single()
      .throwOnError();
    await db
      .from("bike_variants")
      .select("id")
      .eq("id", v.variant)
      .eq("is_active", true)
      .is("deleted_at", null)
      .single()
      .throwOnError();
    await db
      .rpc("record_sale", {
        p_lead_id: v.id,
        p_customer_id: data.customer_id,
        p_variant_id: v.variant,
        p_chassis_no: v.chassis,
        p_sale_date: v.date,
      })
      .throwOnError();
  });
}
export async function saveJob(form: FormData) {
  const { db, staff } = await requireStaff("service");
  const v = jobInput.safeParse(Object.fromEntries(form)).data;
  if (!v) return "Check the job card number.";
  return await write("/bookings", async () => {
    await db
      .from("service_bookings")
      .update({ external_job_card_no: v.job || null, handled_by: staff.id })
      .eq("id", v.id)
      .not("status", "in", "(cancelled,delivered,no_show)")
      .select("id")
      .single()
      .throwOnError();
  });
}
export async function saveBooking(form: FormData) {
  const { db, staff } = await requireStaff("service");
  const v = bookingInput.safeParse(Object.fromEntries(form)).data;
  if (!v) return "Choose a service status.";
  return await write("/bookings", async () => {
    await db
      .from("service_bookings")
      .update({ status: v.status, handled_by: staff.id })
      .eq("id", v.id)
      .not("status", "in", "(cancelled,delivered,no_show)")
      .select("id")
      .single()
      .throwOnError();
  });
}
export async function cancelBooking(form: FormData) {
  const { db } = await requireStaff("service");
  const v = idInput.safeParse(Object.fromEntries(form)).data;
  if (!v) return "Invalid booking.";
  return await write("/bookings", async () => {
    await db
      .rpc("cancel_service_booking", { p_booking_id: v.id })
      .throwOnError();
  });
}
export async function deliver(form: FormData) {
  const { db } = await requireStaff("service");
  const v = deliveryInput.safeParse(Object.fromEntries(form)).data;
  if (!v) return "Enter the odometer reading in whole kilometres.";
  return await write("/bookings", async () => {
    await db
      .rpc("record_service_delivery", { p_booking_id: v.id, p_km: v.km })
      .throwOnError();
  });
}
export async function updateThread(form: FormData) {
  const { db, staff } = await requireStaff();
  const v = threadInput.safeParse({
    unread: 0,
    ...Object.fromEntries(form),
  }).data;
  if (!v) return "Invalid conversation.";
  return await write("/conversations", async () => {
    const pause = v.action === "pause";
    const patch =
      v.action === "read"
        ? { unread_count: 0 }
        : {
            bot_paused: pause,
            paused_reason: pause ? ("staff" as const) : null,
            paused_by: pause ? staff.id : null,
            paused_at: pause ? new Date().toISOString() : null,
          };
    const query = db.from("conversations").update(patch).eq("id", v.id);
    if (v.action === "read") query.eq("unread_count", v.unread);
    else query.eq("bot_paused", !pause);
    await query.select("id").single().throwOnError();
  });
}
export async function checkBot() {
  await requireStaff();
  const target = botURL();
  if ("error" in target) return target.error;
  try {
    const response = await fetch(new URL("/health", target.origin), {
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok)
      return (
        "Bot health check returned HTTP " + response.status + ". Check BOT_URL."
      );
    if (
      !response.headers.get("content-type")?.includes("application/json") ||
      (await response.json())?.ok !== true
    )
      return "Unexpected health response. Check BOT_URL.";
    return "Bot reachable";
  } catch {
    return "Admin server could not reach the bot. Check BOT_URL and network access.";
  }
}
export async function sendReply(form: FormData) {
  const { db } = await requireStaff();
  const v = messageInput.safeParse(Object.fromEntries(form)).data;
  if (!v) return "Enter a message of up to 4,096 characters.";
  const target = botURL();
  if ("error" in target) return target.error;
  let attempted = false;
  try {
    const {
      data: { session },
    } = await db.auth.getSession();
    if (!session) return "Sign in again.";
    attempted = true;
    const response = await fetch(new URL("/staff/reply", target.origin), {
      method: "POST",
      redirect: "manual",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + session.access_token,
      },
      body: JSON.stringify({ conversation: v.id, text: v.text }),
      signal: AbortSignal.timeout(55000),
    });
    if (response.status === 401 || response.status === 403)
      return "Check that the conversation is paused and sign in again.";
    if (response.status === 502)
      return "Bot reported a failure. Check Railway logs and delivery before retrying.";
    if (!response.ok)
      return response.status === 409
        ? "Reply blocked. Check consent and the reply window."
        : "Bot HTTP " + response.status + ". Check delivery before retrying.";
  } catch (error) {
    if (!attempted) return "Unable to read your staff session. Sign in again.";
    if (error instanceof Error && error.name === "TimeoutError")
      return "Bot request timed out. Check delivery before retrying.";
    return "Bot connection failed. Use Check connection and verify delivery before retrying.";
  }
  revalidatePath("/conversations");
  return "Sent";
}
