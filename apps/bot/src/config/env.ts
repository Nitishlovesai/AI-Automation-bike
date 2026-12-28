import { z } from "zod";

export function importConfig() {
  const url = new URL(z.url().parse(process.env.IMPORT_DATABASE_URL));
  if (
    !["postgresql:", "postgres:"].includes(url.protocol) ||
    !url.username ||
    !url.password ||
    url.pathname.length < 2
  )
    throw Error("Invalid import database URL");
  return {
    host: url.hostname,
    port: Number(url.port || 5432),
    database: decodeURIComponent(url.pathname.slice(1)),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    ssl: url.hostname === "127.0.0.1" ? false : { rejectUnauthorized: true },
    connectionTimeoutMillis: 10000,
    max: 1,
  };
}

export function botConfig() {
  return z
    .object({
      SUPABASE_URL: z.url().refine((value) => {
        const url = new URL(value);
        return (
          url.protocol === "https:" ||
          (url.protocol === "http:" &&
            ["localhost", "127.0.0.1"].includes(url.hostname))
        );
      }),
      SUPABASE_SERVICE_ROLE_KEY: z.string().trim().min(1),
    })
    .parse(process.env);
}

export function whatsappConfig() {
  return z
    .object({
      WHATSAPP_TOKEN: z.string().trim().min(1),
      WHATSAPP_PHONE_NUMBER_ID: z.string().regex(/^\d+$/),
      WHATSAPP_VERIFY_TOKEN: z.string().trim().min(1),
      WHATSAPP_APP_SECRET: z.string().trim().min(1),
      WHATSAPP_GRAPH_VERSION: z.string().regex(/^v\d+\.\d+$/),
      PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    })
    .parse(process.env);
}

export type WhatsAppConfig = ReturnType<typeof whatsappConfig>;

export function llmConfig() {
  return z
    .object({
      LLM_PROVIDER: z.literal("gemini"),
      LLM_API_KEY: z.string().trim().min(1),
      LLM_MODEL: z.string().regex(/^gemini-[a-zA-Z0-9.-]+$/),
    })
    .parse(process.env);
}
