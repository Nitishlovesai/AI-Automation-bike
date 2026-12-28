import { dayBounds, PAGE_SIZE, type Filters } from "../filters";
import { requireStaff } from "./access";
import { ENUMS } from "@shared/constants";
function range(p: number): [number, number] {
  return [(p - 1) * PAGE_SIZE, p * PAGE_SIZE - 1];
}
function search(q: string): ["customer.phone" | "customer.name", string] {
  const digits = q.replace(/[ +.-]/g, "");
  return /^\d+$/.test(digits)
    ? ["customer.phone", "%" + digits + "%"]
    : ["customer.name", "%" + q + "%"];
}
export async function leads(f: Filters) {
  const { db } = await requireStaff("sales");
  let query = db
    .from("leads")
    .select(
      "id,created_at,status,source,interested_variant_id,finance_needed,finance_notes,exchange_needed,exchange_details,budget_inr,preferred_color,lost_reason,customer:customers!inner(name,phone,is_active,deleted_at),model:bike_models(name),variant:bike_variants(variant_name)",
      { count: "exact" },
    )
    .eq("is_active", true)
    .is("deleted_at", null)
    .eq("customer.is_active", true)
    .is("customer.deleted_at", null);
  if (f.q) query = query.ilike(...search(f.q));
  const status = ENUMS.lead_status.find((s) => s === f.status);
  if (status) query = query.eq("status", status);
  if (f.date) {
    const [a, b] = dayBounds(f.date);
    query = query.gte("created_at", a).lt("created_at", b);
  }
  return await query
    .order("created_at", { ascending: false })
    .order("id")
    .range(...range(f.p))
    .throwOnError();
}
export async function variants() {
  const { db } = await requireStaff("sales");
  const { data } = await db
    .from("bike_variants")
    .select("id,variant_name,model:bike_models!inner(name)")
    .eq("is_active", true)
    .is("deleted_at", null)
    .eq("model.is_active", true)
    .is("model.deleted_at", null)
    .order("variant_name")
    .throwOnError();
  return data;
}
export async function bookings(f: Filters) {
  const { db } = await requireStaff();
  let query = db
    .from("service_bookings")
    .select(
      "id,status,service_type,external_job_card_no,km_at_service,customer_complaint,slot:service_slots!inner(slot_date,start_time),vehicle:customer_vehicles(registration_no,model_name_text),customer:customers!inner(name,phone)",
      { count: "exact" },
    )
    .eq("customer.is_active", true)
    .is("customer.deleted_at", null);
  if (f.q) query = query.ilike(...search(f.q));
  const status = ENUMS.booking_status.find((s) => s === f.status);
  if (status) query = query.eq("status", status);
  if (f.date) query = query.eq("slot.slot_date", f.date);
  return await query
    .order("slot(slot_date)", { ascending: false })
    .order("slot(start_time)")
    .order("id")
    .range(...range(f.p))
    .throwOnError();
}
export async function inbox(f: Filters) {
  const { db } = await requireStaff();
  let query = db
    .from("conversations")
    .select(
      "id,bot_paused,last_message_at,paused_reason,unread_count,customer:customers!inner(name,phone,opted_out_at,last_inbound_at)",
      { count: "exact" },
    )
    .not("last_message_at", "is", null)
    .eq("customer.is_active", true)
    .is("customer.deleted_at", null);
  if (f.q) query = query.ilike(...search(f.q));
  if (f.status === "unread") query = query.gt("unread_count", 0);
  if (f.status === "paused" || f.status === "active")
    query = query.eq("bot_paused", f.status === "paused");
  if (f.date) {
    const [a, b] = dayBounds(f.date);
    query = query.gte("last_message_at", a).lt("last_message_at", b);
  }
  return await query
    .order("last_message_at", { ascending: false })
    .order("id")
    .range(...range(f.p))
    .throwOnError();
}
export async function messages(id: string, p: number) {
  const { db } = await requireStaff();
  const { data, count } = await db
    .from("messages")
    .select("id,created_at,sender,type,body,wa_status", { count: "exact" })
    .eq("conversation_id", id)
    .order("created_at", { ascending: false })
    .order("id")
    .range(...range(p))
    .throwOnError();
  return { data: data.reverse(), count: count ?? 0 };
}
