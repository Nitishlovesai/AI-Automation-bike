import { z } from "zod";
import { setTimeout as sleep } from "node:timers/promises";
import type { MessageStore } from "../services/messages.js";
import type { WhatsAppConfig } from "../config/env.js";
import type { Choice, Language, Outbound } from "./types.js";
import { TEXT } from "../i18n/index.js";
import { logger } from "../utils/logger.js";
import { normalizePhone } from "../../../../packages/shared/src/phone.js";

const WINDOW = 24 * 60 * 60 * 1000;
const RETRIES = 3;
const BACKOFF_MS = 500;
const API_TIMEOUT_MS = 10000;
const templateNames = new Set<string>();
const rejection = z.object({
  error: z.object({ code: z.number().int().nonnegative().max(9999999) }),
});

async function logRejection(response: Response) {
  let metaCode: number | undefined;
  try {
    const parsed = rejection.safeParse(await response.json());
    metaCode = parsed.data?.error.code;
  } catch {
    // Proxies can return non-JSON errors. Never log response bodies.
    logger.warn(
      { httpStatus: response.status },
      "WhatsApp error body unavailable",
    );
    return;
  }
  logger.warn(
    { httpStatus: response.status, metaCode },
    "WhatsApp rejected request",
  );
}
const messageId = z.object({
  messages: z.array(z.object({ id: z.string().min(1) })).min(1),
});
const label = (length: number) => z.string().trim().min(1).max(length);
const choices = (count: number, length: number) =>
  z
    .array(z.object({ id: label(200), title: label(length) }))
    .min(1)
    .max(count)
    .refine((items) => new Set(items.map((i) => i.id)).size === items.length);

export function insideWindow(timestamp: string | null, now = Date.now()) {
  if (!timestamp) return false;
  const age = now - Date.parse(timestamp);
  return age >= 0 && age < WINDOW;
}

export function whatsappClient(
  config: WhatsAppConfig,
  store: MessageStore,
  request: typeof fetch = fetch,
  wait: (ms: number) => Promise<void> = sleep,
) {
  const endpoint =
    "https://graph.facebook.com/" +
    config.WHATSAPP_GRAPH_VERSION +
    "/" +
    config.WHATSAPP_PHONE_NUMBER_ID +
    "/messages";
  async function post(makeBody: () => Promise<object | null>) {
    for (let attempt = 0; ; attempt++) {
      const body = await makeBody();
      if (!body) return null;
      if (/[^\x21-\x7e]|["']/.test(config.WHATSAPP_TOKEN)) {
        logger.error(
          "Invalid WHATSAPP_TOKEN format. Use the raw token without quotes or Bearer.",
        );
        throw Error("Invalid WhatsApp token format");
      }
      let response: Response;
      try {
        response = await request(endpoint, {
          method: "POST",
          redirect: "manual",
          headers: {
            Authorization: "Bearer " + config.WHATSAPP_TOKEN,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ messaging_product: "whatsapp", ...body }),
          signal: AbortSignal.timeout(API_TIMEOUT_MS),
        });
      } catch (error) {
        const cause = error instanceof Error ? error.cause : undefined;
        const code =
          cause instanceof Object && "code" in cause ? cause.code : undefined;
        const networkCode =
          typeof code === "string" &&
          /^(ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|ENETUNREACH|EHOSTUNREACH|UND_ERR_CONNECT_TIMEOUT|UND_ERR_SOCKET|ERR_TLS_CERT_ALTNAME_INVALID|UNABLE_TO_VERIFY_LEAF_SIGNATURE|CERT_HAS_EXPIRED|ERR_INVALID_CHAR|UND_ERR_INVALID_ARG)$/.test(
            code,
          )
            ? code
            : undefined;
        logger.warn(
          {
            networkCode,
            timeout: error instanceof Error && error.name === "TimeoutError",
          },
          "WhatsApp transport failed",
        );
        throw error;
      }
      if (response.ok) return response;
      if (
        attempt >= RETRIES ||
        (response.status !== 429 && response.status < 500)
      ) {
        await logRejection(response);
        throw Error("WhatsApp rejected request");
      }
      await response.body?.cancel();
      await wait(BACKOFF_MS * 2 ** attempt);
    }
  }

  async function send(
    id: string,
    out: Outbound,
    confirmation?: string,
    staffId?: string,
  ) {
    let pending: string | undefined;
    let waId: string | null = null;
    let step = "context";
    try {
      const response = await post(async () => {
        step = "context";
        const { customer, conversation } = await store.context(id);
        if (!customer.is_active || customer.deleted_at) return null;
        if (confirmation) {
          if (customer.opted_out_at !== confirmation) return null;
        } else if (
          customer.opted_out_at ||
          conversation.bot_paused !== Boolean(staffId)
        )
          return null;
        if (
          out.type === "template"
            ? !customer.opted_in
            : !insideWindow(customer.last_inbound_at)
        )
          return null;
        step = "recipient";
        const to = normalizePhone(customer.phone);
        step = "pending";
        pending ??= staffId
          ? await store.pending(id, conversation.id, out, staffId)
          : await store.pending(id, conversation.id, out);
        step = "request";
        return {
          to,
          recipient_type: "individual",
          ...z.record(z.string(), z.unknown()).parse(out.payload),
        };
      });
      if (!response) return false;
      step = "response";
      waId = messageId.parse(await response.json()).messages[0].id;
      return true;
    } catch (error) {
      logger.error({ step, type: out.type }, "Outbound send failed");
      throw error;
    } finally {
      if (pending) {
        try {
          await store.finish(pending, waId);
        } catch (error) {
          logger.error(
            { accepted: Boolean(waId) },
            "Outbound status save failed",
          );
          throw error;
        }
      }
    }
  }
  function text(id: string, message: string, confirmation?: string) {
    const body = label(4096).parse(message);
    return send(
      id,
      { type: "text", body, payload: { type: "text", text: { body } } },
      confirmation,
    );
  }
  return {
    async sendStaffReply(customerId: string, staffId: string, message: string) {
      const body = label(4096).parse(message);
      return await send(
        customerId,
        { type: "text", body, payload: { type: "text", text: { body } } },
        undefined,
        z.uuid().parse(staffId),
      );
    },
    sendText: (id: string, body: string) => text(id, body),
    async optOut(id: string, language: Language) {
      const first = await store.optOut(id, language);
      return first ? await text(id, TEXT[language].stop, first) : false;
    },
    async sendButtons(id: string, body: string, items: Choice[]) {
      const buttons = choices(3, 20)
        .parse(items)
        .map((reply) => ({ type: "reply", reply }));
      return await send(id, {
        type: "button",
        body,
        payload: {
          type: "interactive",
          interactive: {
            type: "button",
            body: { text: label(1024).parse(body) },
            action: { buttons },
          },
        },
      });
    },
    async sendList(id: string, body: string, button: string, items: Choice[]) {
      const rows = choices(10, 24).parse(items);
      return await send(id, {
        type: "list",
        body,
        payload: {
          type: "interactive",
          interactive: {
            type: "list",
            body: { text: label(1024).parse(body) },
            action: { button: label(20).parse(button), sections: [{ rows }] },
          },
        },
      });
    },
    async sendTemplate(
      id: string,
      name: string,
      code: string,
      values: string[],
    ) {
      if (!templateNames.has(name)) throw Error("Unapproved template");
      const parameters = z
        .array(label(1024))
        .parse(values)
        .map((text) => ({ type: "text", text }));
      return await send(id, {
        type: "template",
        body: name,
        payload: {
          type: "template",
          template: {
            name,
            language: { code: label(16).parse(code) },
            components: parameters.length ? [{ type: "body", parameters }] : [],
          },
        },
      });
    },
    async markRead(waId: string) {
      await post(async () => ({ status: "read", message_id: waId }));
    },
  };
}
export type WhatsAppClient = ReturnType<typeof whatsappClient>;
