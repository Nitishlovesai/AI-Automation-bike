import { createServerClient } from "@supabase/ssr";
import type { Database } from "@shared/db.types";
import { cookies } from "next/headers";
import { settings } from "@/lib/config/env";
export async function server(write = false) {
  const options = settings();
  if (!options) throw Error("Missing admin configuration");
  const jar = await cookies();
  return createServerClient<Database>(options.url, options.key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(items) {
        if (write) for (const i of items) jar.set(i.name, i.value, i.options);
      },
    },
  });
}
