import { TEXT } from "../i18n/index.js";
import { handoverReason } from "../flows/handover.js";
import { route } from "../flows/mainMenu.js";
import { input, EMPTY } from "../flows/common.js";
import type { Showroom } from "../services/showroom.js";
import { agent } from "../ai/agent.js";
import type { MessageStore } from "../services/messages.js";
import { detectLanguage, isStop } from "../utils/language.js";
import { logger } from "../utils/logger.js";
import { createLimiter } from "../utils/rateLimit.js";
import type { WhatsAppClient } from "../whatsapp/client.js";
import type { InboundMessage, Language } from "../whatsapp/types.js";

export function inboundHandler(
  store: MessageStore,
  client: WhatsAppClient,
  db: Showroom,
) {
  const allow = createLimiter();
  return async (m: InboundMessage) => {
    let id: string | null = null;
    let language: Language = "en";
    let attempted = false;
    let stage = "receive";
    const stop = m.type === "text" && isStop(m.body);
    try {
      id = await store.receive(m);
      if (!id) {
        logger.info("Duplicate inbound ignored");
        return;
      }
      logger.info("Inbound saved");
      stage = "context";
      if (stop) {
        await client.optOut(id, detectLanguage(m.body));
        return;
      }
      const { customer, conversation } = await store.context(id);
      if (
        customer.opted_out_at ||
        !customer.is_active ||
        customer.deleted_at ||
        conversation.bot_paused
      ) {
        logger.info({ paused: conversation.bot_paused }, "Bot reply disabled");
        return;
      }
      language = customer.preferred_language;
      const reason = handoverReason(m);
      const permitted = allow(m.phone);
      if (!permitted) {
        logger.info("Inbound rate limited");
        if (reason) await store.pause(id, reason);
        return;
      }
      stage = "session";
      const session = await store.session(id);
      if (m.type === "text" && !session.flow)
        language = detectLanguage(m.body, language);
      if (language !== customer.preferred_language)
        await store.language(id, language);
      const copy = TEXT[language];
      stage = "route";
      const reply = await route(
        input(db, id, m, language, session),
        session.flow,
        agent,
      );
      stage = "reply";
      if (reply.pause) {
        try {
          attempted = true;
          await client.sendText(id, reply.body);
          await store.saveSession(id, EMPTY);
        } finally {
          await store.pause(id, reply.pause);
        }
        return;
      }
      attempted = true;
      const sent = reply.list
        ? await client.sendList(id, reply.body, copy.choose, reply.choices)
        : reply.choices.length
          ? await client.sendButtons(id, reply.body, reply.choices)
          : await client.sendText(id, reply.body);
      logger.info({ sent }, "Bot reply result");
      stage = "saveSession";
      if (sent) await store.saveSession(id, reply.session);
    } catch (error) {
      const code =
        error instanceof Object && "code" in error ? error.code : undefined;
      const dbCode =
        typeof code === "string" && /^(?:PGRST\d{3}|[A-Z0-9]{5})$/.test(code)
          ? code
          : undefined;
      logger.error({ stage, dbCode }, "Inbound processing failed");
      if (!id || stop) return;
      // A transport error can mean Meta accepted the first message. Avoid a second send.
      try {
        if (!attempted) await client.sendText(id, TEXT[language].fallback);
      } finally {
        await store.pause(id, "bot_failure");
      }
    }
  };
}
