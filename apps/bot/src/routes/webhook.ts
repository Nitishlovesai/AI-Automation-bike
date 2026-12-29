import express from "express";
import { z } from "zod";
import type { WhatsAppConfig } from "../config/env.js";
import { validSignature } from "../whatsapp/signature.js";
import { parseWebhook } from "../whatsapp/parse.js";
import type { Event } from "../whatsapp/types.js";
import { logger } from "../utils/logger.js";

const verification = z.object({
  "hub.mode": z.literal("subscribe"),
  "hub.verify_token": z.string(),
  "hub.challenge": z.string().min(1),
});
export function webhook(
  config: WhatsAppConfig,
  processEvent: (event: Event) => Promise<void>,
) {
  const router = express.Router();
  const active = new Map<string, Promise<void>>();
  // Keep back-to-back messages for the same phone in order, including STOP.
  async function dispatch(event: Event) {
    const key = "message" in event ? event.message.phone : event.id;
    const previous = active.get(key);
    async function handle() {
      try {
        if (previous) await previous;
        await processEvent(event);
      } catch {
        logger.error("Webhook event processing failed");
      }
    }
    const current = handle();
    active.set(key, current);
    try {
      await current;
    } finally {
      if (active.get(key) === current) active.delete(key);
    }
  }
  router.get("/", (req, res) => {
    const result = verification.safeParse(req.query);
    if (
      !result.success ||
      result.data["hub.verify_token"] !== config.WHATSAPP_VERIFY_TOKEN
    ) {
      res.sendStatus(403);
      return;
    }
    res.type("text/plain").send(result.data["hub.challenge"]);
  });
  router.post(
    "/",
    express.raw({ type: "application/json", limit: "3mb", inflate: false }),
    (req, res) => {
      const bytes: unknown = req.body;
      if (
        !Buffer.isBuffer(bytes) ||
        !validSignature(
          bytes,
          req.get("X-Hub-Signature-256"),
          config.WHATSAPP_APP_SECRET,
        )
      ) {
        res.sendStatus(401);
        return;
      }
      res.sendStatus(200);
      setImmediate(() => {
        try {
          const { events, inbound, statuses, invalid, numberMismatch } =
            parseWebhook(
              JSON.parse(bytes.toString("utf8")),
              config.WHATSAPP_PHONE_NUMBER_ID,
            );
          logger.info(
            { inbound, statuses, invalid, numberMismatch },
            "WhatsApp webhook summary",
          );
          for (const event of events) {
            if ("status" in event && event.status === "failed") {
              logger.warn(
                { metaCode: event.metaCode },
                "WhatsApp delivery failed",
              );
            }
            void dispatch(event);
          }
        } catch {
          logger.warn("Invalid signed webhook payload");
        }
      });
    },
  );
  return router;
}
