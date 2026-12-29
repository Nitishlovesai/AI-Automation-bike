import { z } from "zod";
const url = z.url().refine((v) => {
  const u = new URL(v);
  return (
    !u.username &&
    !u.password &&
    (u.protocol === "https:" ||
      (u.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(u.hostname)))
  );
});
export function settings() {
  const result = z.object({ url, key: z.string().trim().min(1) }).safeParse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    key: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
  return result.data;
}
export function botURL(): { origin: string } | { error: string } {
  const raw = process.env.BOT_URL?.trim();
  if (!raw)
    return {
      error: "BOT_URL is missing from the admin server environment.",
    } as const;
  const parsed = url.safeParse(raw);
  if (parsed.success) {
    const target = new URL(parsed.data);
    if (
      target.pathname === "/" &&
      !target.search &&
      !target.hash &&
      !(
        process.env.NETLIFY &&
        ["localhost", "127.0.0.1"].includes(target.hostname)
      )
    ) {
      return { origin: target.origin } as const;
    }
  }
  return {
    error: "Set BOT_URL to the public HTTPS bot domain without a path.",
  } as const;
}
