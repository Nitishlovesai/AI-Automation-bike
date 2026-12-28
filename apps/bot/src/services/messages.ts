import type { createBotClient } from "../db/supabase.js";
import type {
  InboundMessage,
  Language,
  Reason,
  Outbound,
  Status,
  Session,
} from "../whatsapp/types.js";
import { normalizePhone } from "../../../../packages/shared/src/phone.js";
type Db = ReturnType<typeof createBotClient>;
const SESSION_TIMEOUT = 30 * 60 * 1000;

export function sessionExpired(updated: string, now = Date.now()) {
  return now - Date.parse(updated) > SESSION_TIMEOUT;
}

export function messageStore(db: Db) {
  async function context(customerId: string) {
    const { data: customer } = await db
      .from("customers")
      .select(
        "id,phone,preferred_language,opted_in,opted_out_at,last_inbound_at,is_active,deleted_at",
      )
      .eq("id", customerId)
      .single()
      .throwOnError();
    const { data: conversation } = await db
      .from("conversations")
      .select("id,bot_paused")
      .eq("customer_id", customerId)
      .single()
      .throwOnError();
    return { customer, conversation };
  }
  async function saveSession(customerId: string, session: Session) {
    await db
      .from("chat_sessions")
      .upsert(
        { customer_id: customerId, ...session },
        { onConflict: "customer_id" },
      )
      .throwOnError();
  }
  return {
    context,
    async receive(m: InboundMessage) {
      const { data: id } = await db
        .rpc("accept_inbound_message", {
          p_wa_message_id: m.id,
          p_phone: normalizePhone(m.phone),
          p_received_at: m.receivedAt,
          p_type: m.type,
          p_body: m.body,
          p_payload: { replyId: m.replyId, mediaId: m.mediaId },
        })
        .throwOnError();
      if (!id) return null;
      const { data } = await db
        .from("messages")
        .select("customer_id")
        .eq("id", id)
        .single()
        .throwOnError();
      return data.customer_id;
    },
    async language(id: string, language: Language) {
      await db
        .from("customers")
        .update({ preferred_language: language })
        .eq("id", id)
        .throwOnError();
    },
    async optOut(id: string, language: Language) {
      const { data } = await db
        .from("customers")
        .update({
          preferred_language: language,
          opted_in: false,
          opted_out_at: new Date().toISOString(),
        })
        .eq("id", id)
        .is("opted_out_at", null)
        .select("opted_out_at")
        .maybeSingle()
        .throwOnError();
      return data?.opted_out_at ?? null;
    },
    async pause(id: string, reason: Reason) {
      await db
        .from("conversations")
        .update({
          bot_paused: true,
          paused_reason: reason,
          paused_at: new Date().toISOString(),
          paused_by: null,
        })
        .eq("customer_id", id)
        .eq("bot_paused", false)
        .throwOnError();
    },
    async session(id: string): Promise<Session> {
      const { data } = await db
        .from("chat_sessions")
        .select("flow,step,data,updated_at")
        .eq("customer_id", id)
        .maybeSingle()
        .throwOnError();
      if (data && !sessionExpired(data.updated_at))
        return { flow: data.flow, step: data.step, data: data.data };
      const empty = { flow: null, step: null, data: {} };
      if (data) await saveSession(id, empty);
      return empty;
    },
    saveSession,
    async pending(
      id: string,
      conversationId: string,
      out: Outbound,
      staffId?: string,
    ) {
      const { data } = await db
        .from("messages")
        .insert({
          customer_id: id,
          conversation_id: conversationId,
          direction: "out",
          sender: staffId ? "staff" : "bot",
          staff_id: staffId,
          ...out,
        })
        .select("id")
        .single()
        .throwOnError();
      return data.id;
    },
    async finish(id: string, waId: string | null) {
      await db
        .from("messages")
        .update({
          wa_message_id: waId,
          wa_status: waId ? "sent" : "failed",
          error: waId ? null : "Delivery not confirmed",
        })
        .eq("id", id)
        .throwOnError();
    },
    async delivery(id: string, status: Status) {
      const allowed: Record<Status, Status[]> = {
        sent: [],
        delivered: ["sent"],
        read: ["sent", "delivered"],
        failed: ["sent"],
      };
      if (!allowed[status].length) return;
      await db
        .from("messages")
        .update({ wa_status: status })
        .eq("direction", "out")
        .eq("wa_message_id", id)
        .in("wa_status", allowed[status])
        .throwOnError();
    },
  };
}
export type MessageStore = ReturnType<typeof messageStore>;
