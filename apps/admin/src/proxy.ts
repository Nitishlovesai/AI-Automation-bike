import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { settings } from "@/lib/config/env";
export async function proxy(request: NextRequest) {
  const options = settings();
  if (!options) return NextResponse.next();
  let response = NextResponse.next({ request });
  const client = createServerClient(options.url, options.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(items) {
        for (const item of items) request.cookies.set(item.name, item.value);
        response = NextResponse.next({ request });
        for (const item of items)
          response.cookies.set(item.name, item.value, item.options);
      },
    },
  });
  await client.auth.getUser();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = {
  matcher: [
    "/",
    "/login",
    "/leads/:path*",
    "/conversations/:path*",
    "/bookings/:path*",
  ],
};
