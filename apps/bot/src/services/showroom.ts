import type { createBotClient } from "../db/supabase.js";
import { leadService } from "./leads.js";
import { bookings } from "./bookings.js";
import { ist } from "../utils/dates.js";
const FAQ_TTL = 10 * 60 * 1000;

export function showroom(db: ReturnType<typeof createBotClient>) {
  let faqCache:
    | { expires: number; rows: { question: string; answer: string }[] }
    | undefined;
  return {
    ...bookings(db),
    lead: leadService(db),
    async models() {
      const { data } = await db
        .from("bike_models")
        .select("id,name,specs")
        .eq("is_active", true)
        .is("deleted_at", null)
        .order("sort_order")
        .order("name")
        .throwOnError();
      return data;
    },
    async variants(model: string) {
      const { data } = await db
        .from("bike_variants")
        .select(
          "id,model_id,variant_name,colors,ex_showroom_price_inr,approx_on_road_price_inr",
        )
        .eq("model_id", model)
        .eq("is_active", true)
        .is("deleted_at", null)
        .order("variant_name")
        .throwOnError();
      return data;
    },
    async offers(model: string, variant: string) {
      const { date } = ist();
      const { data } = await db
        .from("offers")
        .select("title,description,variant_id,model_id")
        .eq("is_active", true)
        .lte("valid_from", date)
        .gte("valid_to", date)
        .throwOnError();
      return data.filter(
        (o) =>
          (!o.model_id || o.model_id === model) &&
          (!o.variant_id || o.variant_id === variant),
      );
    },
    async part(
      customer_id: string,
      part_name: string,
      bike_model_text: string,
      photo_media_id?: string,
    ) {
      await db
        .from("parts_enquiries")
        .insert({ customer_id, part_name, bike_model_text, photo_media_id })
        .throwOnError();
    },
    async faqs() {
      if (faqCache && Date.now() < faqCache.expires) return faqCache.rows;
      const { data } = await db
        .from("faqs")
        .select("question,answer")
        .eq("is_active", true)
        .order("sort_order")
        .throwOnError();
      faqCache = { expires: Date.now() + FAQ_TTL, rows: data };
      return data;
    },
    async history(id: string) {
      const { data } = await db
        .from("messages")
        .select("direction,body")
        .eq("customer_id", id)
        .order("created_at", { ascending: false })
        .limit(10)
        .throwOnError();
      return data.reverse();
    },
  };
}
export type Showroom = ReturnType<typeof showroom>;
