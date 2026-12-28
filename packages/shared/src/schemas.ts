import { z } from "zod";
import { normalizePhone } from "./phone.js";

const text = z
  .string()
  .trim()
  .min(1)
  .refine((s) => !s.includes("\0"));
const id = text
  .transform((s) => s.toUpperCase().replace(/[ -]/g, ""))
  .pipe(z.string().regex(/^[A-Z0-9]+$/));
export const phoneSchema = z.unknown().transform((input, ctx) => {
  try {
    return normalizePhone(input);
  } catch {
    ctx.addIssue({ code: "custom", message: "Invalid Indian mobile number" });
    return z.NEVER;
  }
});
export const importSchema = z
  .object({
    phone: phoneSchema,
    name: text.optional(),
    area: text.optional(),
    city: text.optional(),
    address: text.optional(),
    model: text.optional(),
    registration_no: id.optional(),
    chassis_no: id.optional(),
    purchase_date: z.iso.date().optional(),
  })
  .strict()
  .superRefine((row, ctx) => {
    if (
      row.model ||
      row.purchase_date ||
      row.registration_no ||
      row.chassis_no
    ) {
      if (!row.model)
        ctx.addIssue({
          code: "custom",
          path: ["model"],
          message: "Bike model required",
        });
      if (!row.registration_no && !row.chassis_no)
        ctx.addIssue({
          code: "custom",
          path: ["registration_no"],
          message: "Registration or chassis required to match bike",
        });
    }
  });
export type ImportRow = z.infer<typeof importSchema>;
type Source = { row: number; cells: string[] };
export type Rejection = Source & { reason: string };
export type ImportSheet = {
  accepted: (Source & { data: ImportRow })[];
  rejected: Rejection[];
};
