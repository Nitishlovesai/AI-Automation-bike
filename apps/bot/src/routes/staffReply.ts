import { z } from "zod";
import type { RequestHandler } from "express";
import type { staffAccess } from "../services/staffAccess.js";
import type { WhatsAppClient } from "../whatsapp/client.js";
import { logger } from "../utils/logger.js";
export function staffReply(
  access: ReturnType<typeof staffAccess>,
  client: Pick<WhatsAppClient, "sendStaffReply">,
): RequestHandler {
  return async (req, res) => {
    const token = req.get("authorization")?.match(/^Bearer ([^\s]+)$/)?.[1];
    if (!token) {
      res.sendStatus(401);
      return;
    }
    const parsed = z
      .strictObject({
        conversation: z.uuid(),
        text: z.string().trim().min(1).max(4096),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.sendStatus(400);
      return;
    }
    try {
      const user = await access(token, parsed.data.conversation);
      if (!user) {
        res.sendStatus(403);
        return;
      }
      const sent = await client.sendStaffReply(
        user.customerId,
        user.staffId,
        parsed.data.text,
      );
      res.sendStatus(sent ? 200 : 409);
    } catch {
      logger.error("Staff reply failed");
      res.sendStatus(502);
    }
  };
}
