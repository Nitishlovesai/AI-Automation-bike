import { cache } from "react";
import { redirect } from "next/navigation";
import { server } from "../supabase/server";
import { settings } from "../config/env";
import type { Database } from "@shared/db.types";
export type Role = Database["public"]["Enums"]["staff_role"];
export function home(role: Role) {
  return role === "service" ? "/bookings" : "/leads";
}
export const current = cache(async () => {
  if (!settings()) return null;
  const db = await server();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return null;
  const { data: staff } = await db
    .from("staff_profiles")
    .select("id,full_name,role")
    .eq("id", user.id)
    .eq("is_active", true)
    .maybeSingle()
    .throwOnError();
  return staff ? { db, staff } : null;
});
export async function requireStaff(area?: "sales" | "service") {
  const result = await current();
  if (!result) redirect("/login");
  if (area && result.staff.role !== "owner" && result.staff.role !== area)
    redirect(home(result.staff.role));
  return result;
}
