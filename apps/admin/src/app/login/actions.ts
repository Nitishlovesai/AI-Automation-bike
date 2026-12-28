"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { settings } from "@/lib/config/env";
import { server } from "@/lib/supabase/server";
import { home } from "@/lib/queries/access";
export async function login(_previous: string, form: FormData) {
  const result = z
    .object({
      email: z.string().trim().email(),
      password: z.string().min(1).max(512),
    })
    .safeParse(Object.fromEntries(form));
  if (!result.success) return "Enter your work email and password.";
  if (!settings())
    return "Sign-in is unavailable. Ask the owner to configure Supabase for this panel.";
  let target: string;
  try {
    const db = await server(true);
    const { data, error } = await db.auth.signInWithPassword(result.data);
    if (error || !data.user)
      return "Check your email and password, then try again.";
    const { data: staff } = await db
      .from("staff_profiles")
      .select("role")
      .eq("id", data.user.id)
      .eq("is_active", true)
      .maybeSingle();
    if (!staff) {
      await db.auth.signOut({ scope: "local" });
      return "This account has no active staff profile. Contact the owner.";
    }
    target = home(staff.role);
  } catch {
    return "Unable to reach the sign-in service. Please try again.";
  }
  redirect(target);
}
export async function logout() {
  const db = await server(true);
  const { error } = await db.auth.signOut({ scope: "local" });
  if (error) throw Error("Sign out failed");
  redirect("/login");
}
