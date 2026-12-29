import express from "express";
import { whatsappConfig } from "./config/env.js";
import { createBotClient } from "./db/supabase.js";
import { inboundHandler } from "./handlers/inbound.js";
import { health } from "./routes/health.js";
import { webhook } from "./routes/webhook.js";
import { staffReply } from "./routes/staffReply.js";
import { staffAccess } from "./services/staffAccess.js";
import { messageStore } from "./services/messages.js";
import { showroom } from "./services/showroom.js";
import { logger } from "./utils/logger.js";
import { graphTransport, whatsappClient } from "./whatsapp/client.js";
import type { NextFunction, Request, Response } from "express";

export function startBot() {
  const config = whatsappConfig();
  const db = createBotClient();
  const store = messageStore(db);
  const client = whatsappClient(config, store, graphTransport());
  const inbound = inboundHandler(store, client, showroom(db));
  const app = express();
  app.disable("x-powered-by");
  app.get("/health", health);
  app.post(
    "/staff/reply",
    express.json({ limit: "32kb" }),
    staffReply(staffAccess(db), client),
  );
  app.use(
    "/webhook",
    webhook(config, async (event) => {
      if ("message" in event) await inbound(event.message);
      else await store.delivery(event.id, event.status);
    }),
  );
  app.use(
    (error: unknown, _req: Request, res: Response, next: NextFunction) => {
      if (res.headersSent) return next(error);
      logger.warn("Rejected HTTP request");
      res.sendStatus(400);
    },
  );
  return app.listen(config.PORT, (error?: Error) => {
    if (error) {
      logger.error("Unable to listen on configured port");
      process.exitCode = 1;
      return;
    }
    logger.info({ port: config.PORT }, "WhatsApp bot listening");
  });
}
try {
  startBot();
} catch {
  logger.error("Bot startup failed. Check the required server settings.");
  process.exitCode = 1;
}
