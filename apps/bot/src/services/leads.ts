import type { createBotClient } from "../db/supabase.js";
import type { TablesUpdate } from "../../../../packages/shared/src/db.types.js";
type Interest = Pick<
  TablesUpdate<"leads">,
  | "interested_model_id"
  | "interested_variant_id"
  | "finance_needed"
  | "finance_notes"
  | "exchange_needed"
  | "exchange_details"
>;
export function leadService(db: ReturnType<typeof createBotClient>) {
  return async (customer_id: string, interest: Interest = {}) => {
    async function open() {
      const { data } = await db
        .from("leads")
        .select("id,interested_model_id,interested_variant_id")
        .eq("customer_id", customer_id)
        .eq("is_active", true)
        .is("deleted_at", null)
        .not("status", "in", "(won,lost)")
        .maybeSingle()
        .throwOnError();
      return data;
    }
    let lead = await open();
    if (!lead) {
      const { data, error } = await db
        .from("leads")
        .insert({ customer_id, source: "whatsapp", ...interest })
        .select("id")
        .single();
      if (data) return data.id;
      if (error?.code !== "23505") throw Error("Lead creation failed");
      lead = await open();
    }
    if (!lead) throw Error("No active lead");
    // A model-only test ride should preserve a previously chosen variant.
    if (interest.interested_model_id && !interest.interested_variant_id) {
      interest = {
        ...interest,
        interested_variant_id:
          lead.interested_model_id === interest.interested_model_id
            ? lead.interested_variant_id
            : null,
      };
    }
    if (Object.keys(interest).length)
      await db
        .from("leads")
        .update(interest)
        .eq("id", lead.id)
        .is("deleted_at", null)
        .eq("is_active", true)
        .not("status", "in", "(won,lost)")
        .select("id")
        .single()
        .throwOnError();
    return lead.id;
  };
}
