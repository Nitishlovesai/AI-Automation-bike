import { z } from "zod";
import { phoneSchema } from "../../../../packages/shared/src/schemas.js";
import { ENUMS } from "../../../../packages/shared/src/constants.js";
import type { Event, InboundMessage } from "./types.js";

const id = z.string().trim().min(1);
const reply = z.object({ id, title: id });
const msg = z.object({
  id,
  from: phoneSchema,
  timestamp: z.string().regex(/^\d{1,10}$/),
  type: id,
  text: z.object({ body: z.string() }).optional(),
  interactive: z
    .object({
      type: id,
      button_reply: reply.optional(),
      list_reply: reply.optional(),
    })
    .optional(),
  button: z.object({ payload: id, text: id }).optional(),
  image: z.object({ id, caption: z.string().optional() }).optional(),
});
const delivery = z.object({ id, status: z.enum(ENUMS.wa_status) });
const failureDetails = z.object({
  errors: z.array(
    z.object({ code: z.number().int().nonnegative().max(9999999) }),
  ),
});
const envelope = z.object({
  object: z.literal("whatsapp_business_account"),
  entry: z.array(
    z.object({
      changes: z.array(z.object({ field: id, value: z.unknown() })),
    }),
  ),
});
const valueSchema = z.object({
  metadata: z.object({ phone_number_id: id }),
  messages: z.array(z.unknown()).optional(),
  statuses: z.array(z.unknown()).optional(),
});
function parseMessage(raw: unknown): InboundMessage | undefined {
  const result = msg.safeParse(raw);
  if (!result.success) return;
  const m = result.data;
  const base = {
    id: m.id,
    phone: m.from,
    receivedAt: new Date(Number(m.timestamp) * 1000).toISOString(),
  };
  switch (m.type) {
    case "text":
      return m.text && { ...base, type: "text", body: m.text.body };
    case "image":
      return (
        m.image && {
          ...base,
          type: "image",
          mediaId: m.image.id,
          body: m.image.caption ?? "",
        }
      );
    case "button":
      return (
        m.button && {
          ...base,
          type: "button",
          replyId: m.button.payload,
          body: m.button.text,
        }
      );
    case "interactive": {
      const i = m.interactive;
      const r =
        i?.type === "button_reply"
          ? i.button_reply
          : i?.type === "list_reply"
            ? i.list_reply
            : undefined;
      if (r)
        return {
          ...base,
          type: i?.type === "button_reply" ? "button" : "list",
          replyId: r.id,
          body: r.title,
        };
      if (i?.type === "button_reply" || i?.type === "list_reply") return;
    }
  }
  return { ...base, type: "other", body: "" };
}

export function parseWebhook(raw: unknown, numberId: string) {
  const events: Event[] = [];
  let invalid = 0;
  let numberMismatch = 0;
  let inbound = 0;
  for (const entry of envelope.parse(raw).entry) {
    for (const change of entry.changes) {
      if (change.field !== "messages") continue;
      const result = valueSchema.safeParse(change.value);
      if (!result.success) {
        invalid++;
        continue;
      }
      const value = result.data;
      if (value.metadata.phone_number_id !== numberId) {
        numberMismatch++;
        continue;
      }
      for (const item of value.messages ?? []) {
        const message = parseMessage(item);
        if (message) {
          events.push({ message });
          inbound++;
        } else invalid++;
      }
      for (const item of value.statuses ?? []) {
        const status = delivery.safeParse(item);
        if (!status.success) {
          invalid++;
          continue;
        }
        if (status.data.status === "failed") {
          // Preserve the status even if error details are missing or malformed.
          const metaCode = failureDetails.safeParse(item).data?.errors[0]?.code;
          events.push({ ...status.data, metaCode });
        } else events.push(status.data);
      }
    }
  }
  return {
    events,
    invalid,
    numberMismatch,
    inbound,
    statuses: events.length - inbound,
  };
}
