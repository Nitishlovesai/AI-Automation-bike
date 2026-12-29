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
// Never infer a session-token destination from a partial match or an unknown host.
const RAILWAY_HOST = "ai-automation-bike-production.up.railway.app";
export function botURL(): { origin: string } | { error: string } {
  const raw = process.env.BOT_URL?.trim();
  if (!raw)
    return { error: "BOT_URL is missing from the admin server environment." };
  const candidate = raw
    .replace(/^BOT_URL\s*=\s*/, "")
    .replace(/^(["'])(.*)\1$/, "$2")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/(?:health|webhook|staff\/reply)?\/?$/, "");
  if (candidate.toLowerCase() === RAILWAY_HOST)
    return { origin: "https://" + RAILWAY_HOST };
  const value = raw;
  if (/[\s\\]/.test(value) || !/^https?:\/\//i.test(value))
    return {
      error:
        "BOT_URL format invalid. Paste only the full HTTPS URL as plain text.",
    };
  const parsed = z.url().safeParse(value);
  if (!parsed.success)
    return {
      error: "BOT_URL could not be parsed. Check the domain and scheme.",
    };
  const target = new URL(parsed.data);
  if (
    target.username ||
    target.password ||
    target.search ||
    target.hash ||
    target.pathname !== "/"
  )
    return {
      error: "Remove credentials, path, query and fragment from BOT_URL.",
    };
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname);
  if (local && process.env.NETLIFY)
    return {
      error:
        "Netlify received a local BOT_URL. Check the production runtime value.",
    };
  if (!url.safeParse(value).success)
    return { error: "BOT_URL requires HTTPS for this host." };
  return { origin: target.origin };
}
