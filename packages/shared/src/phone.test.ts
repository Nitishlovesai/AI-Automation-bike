import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { normalizePhone } from "./phone.js";

const fixture = readFileSync("supabase/seed.sql", "utf8").match(
  /inbound tests: (91\d{10})/,
)?.[1];
if (!fixture) throw new Error("Missing test phone in seed");
const mobile = fixture.slice(2);

test("normalizes local, international and numeric spreadsheet values", () => {
  for (const input of [
    mobile,
    Number(mobile),
    Number(fixture),
    fixture,
    "+" + fixture,
    "00" + fixture,
    "0" + mobile,
    " +91 " + mobile.slice(0, 5) + "-" + mobile.slice(5),
  ])
    expect(normalizePhone(input)).toBe(fixture);
});

test("rejects invalid numbers without including the input in errors", () => {
  for (const input of [
    "",
    null,
    undefined,
    [],
    false,
    -Number(mobile),
    Number(mobile) + 0.5,
    mobile.slice(1),
    "5" + mobile.slice(1),
    "+1" + mobile,
    "-" + mobile,
    mobile + " ext",
    fixture + "0",
    mobile + "\n" + mobile,
    "91" + fixture,
  ])
    expect(() => normalizePhone(input)).toThrow(
      /^Invalid Indian mobile number$/,
    );
});
