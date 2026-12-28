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
export function botURL() {
  return url.parse(process.env.BOT_URL);
}
