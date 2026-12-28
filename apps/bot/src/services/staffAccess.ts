import type { createBotClient } from "../db/supabase.js";
export function staffAccess(db: ReturnType<typeof createBotClient>) {
  return async (token: string, conversation: string) => {
    const {
      data: { user },
      error,
    } = await db.auth.getUser(token);
    if (error || !user) return null;
    const { data: staff } = await db
      .from("staff_profiles")
      .select("id")
      .eq("id", user.id)
      .eq("is_active", true)
      .in("role", ["owner", "sales", "service"])
      .maybeSingle()
      .throwOnError();
    if (!staff) return null;
    const { data: thread } = await db
      .from("conversations")
      .select("customer_id")
      .eq("id", conversation)
      .eq("bot_paused", true)
      .maybeSingle()
      .throwOnError();
    return thread
      ? { staffId: staff.id, customerId: thread.customer_id }
      : null;
  };
}
