import { z } from "zod";

export const PAGE_SIZE = 25;
const page = z.coerce.number().int().min(1).max(100000).catch(1);
export const filters = z.object({
  q: z
    .string()
    .trim()
    .max(80)
    .regex(/^[\p{L}\p{M}0-9 +.-]*$/u)
    .catch(""),
  status: z.string().max(32).catch(""),
  date: z.iso.date().catch(""),
  p: page,
  id: z.uuid().catch(""),
  messages: page,
});
export type Filters = z.output<typeof filters>;
export type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
export function link(path: string, f: Filters, override: Partial<Filters>) {
  const s = new URLSearchParams();
  for (const [key, v] of Object.entries({ ...f, ...override }))
    if (v && v !== 1) s.set(key, String(v));
  return path + "?" + s.toString();
}
export function dayBounds(date: string) {
  const start = new Date(date + "T00:00:00+05:30");
  return [
    start.toISOString(),
    new Date(start.getTime() + 86400000).toISOString(),
  ];
}
export function timestamp(value: string | null) {
  return value
    ? new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(value))
    : "—";
}
export function display(s: string) {
  return s.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
}
export function replyAllowed(last: string | null, now = Date.now()) {
  if (!last) return false;
  const age = now - Date.parse(last);
  return age >= 0 && age < 86400000;
}
