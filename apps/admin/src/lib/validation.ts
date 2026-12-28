import { z } from "zod";
import { ENUMS } from "../../../../packages/shared/src/constants";
const id = z.uuid();
export const leadInput = z
  .object({
    id,
    status: z.enum(ENUMS.lead_status).exclude(["won"]),
    reason: z.union([z.enum(ENUMS.lost_reason), z.literal("")]).optional(),
  })
  .refine((v) => v.status !== "lost" || !!v.reason);
export const saleInput = z.object({
  id,
  variant: z.uuid(),
  chassis: z.string().trim().min(1).max(80),
  date: z.iso.date(),
});
export const bookingInput = z.object({
  id,
  status: z
    .enum(ENUMS.booking_status)
    .exclude(["delivered", "cancelled", "booked"]),
});
export const deliveryInput = z.object({
  id,
  km: z
    .string()
    .regex(/^\d{1,9}$/)
    .transform(Number),
});
export const jobInput = z.object({ id, job: z.string().trim().max(100) });
export const threadInput = z.object({
  id,
  action: z.enum(["pause", "resume", "read"]),
  unread: z.coerce.number().int().nonnegative(),
});
export const messageInput = z.object({
  id,
  text: z.string().trim().min(1).max(4096),
});
export const idInput = z.object({ id });
