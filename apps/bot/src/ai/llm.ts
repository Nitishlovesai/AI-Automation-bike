import { z } from "zod";
import { llmConfig } from "../config/env.js";
import { logger } from "../utils/logger.js";

const part = z.looseObject({
  functionCall: z
    .object({
      name: z.string(),
      args: z.record(z.string(), z.unknown()).default({}),
      id: z.string().optional(),
    })
    .optional(),
});
const responseSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({ role: z.literal("model"), parts: z.array(part) }),
      }),
    )
    .min(1),
  usageMetadata: z
    .object({ totalTokenCount: z.number().optional() })
    .optional(),
});
export type Turn = { role: "user" | "model"; parts: object[] };
export type Chat = (
  system: string,
  contents: Turn[],
  tools: object[],
) => Promise<{
  content: Turn;
  call: { name: string; args: Record<string, unknown>; id?: string };
}>;
export const chat: Chat = async (system, contents, tools) => {
  const config = llmConfig();
  const started = Date.now();
  let tokens: number | undefined;
  try {
    const url =
      "https://generativelanguage.googleapis.com/v1beta/models/" +
      config.LLM_MODEL +
      ":generateContent";
    const res = await fetch(url, {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": config.LLM_API_KEY,
      },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        tools: [{ functionDeclarations: tools }],
        toolConfig: { functionCallingConfig: { mode: "ANY" } },
        generationConfig: { temperature: 0.1 },
      }),
    });
    if (!res.ok) throw Error("Gemini request failed");
    const result = responseSchema.parse(await res.json());
    tokens = result.usageMetadata?.totalTokenCount;
    const content = result.candidates[0].content;
    const calls = content.parts.flatMap((p) =>
      p.functionCall ? [p.functionCall] : [],
    );
    if (calls.length !== 1) throw Error("Expected one function call");
    return { content, call: calls[0] };
  } finally {
    logger.info(
      {
        model: config.LLM_MODEL,
        tokens: tokens ?? null,
        latencyMs: Date.now() - started,
      },
      "Gemini",
    );
  }
};
