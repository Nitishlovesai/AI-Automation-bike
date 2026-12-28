const INDIAN_MOBILE = /^(?:(?:\+91|0091|91|0))?([6-9]\d{9})$/;

/** Reject ambiguous values instead of guessing from the last ten digits. */
export function normalizePhone(value: unknown): string {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) {
    value = String(value);
  }
  if (typeof value === "string") {
    const compact = value.trim().replace(/[ \t\u00a0-]/g, "");
    const match = INDIAN_MOBILE.exec(compact);
    if (match && !value.trim().startsWith("-")) return "91" + match[1];
  }
  throw new TypeError("Invalid Indian mobile number");
}
