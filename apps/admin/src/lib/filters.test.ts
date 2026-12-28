import { test, expect } from "vitest";
import { filters, dayBounds, link, replyAllowed } from "./filters";
test("date filters use Indian midnight, and pagination preserves active search", () => {
  expect(dayBounds("2026-12-29")).toEqual([
    "2026-12-28T18:30:00.000Z",
    "2026-12-29T18:30:00.000Z",
  ]);
  const f = filters.parse({
    p: "-1",
    q: "राम",
    date: "invalid",
    status: "new",
  });
  expect(f).toMatchObject({ p: 1, date: "", q: "राम" });
  expect(link("/leads", f, { p: 2 })).toContain("status=new&p=2");
});
test("reply window excludes missing, future and day-old timestamps", () => {
  const start = "2026-12-29T00:00:00Z",
    now = Date.parse(start);
  expect(replyAllowed(null)).toBe(false);
  expect(replyAllowed(start, now - 1)).toBe(false);
  expect(replyAllowed(start, now + 86399999)).toBe(true);
  expect(replyAllowed(start, now + 86400000)).toBe(false);
});
