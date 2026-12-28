import { z } from "zod";
import type { Input, Reply } from "../../flows/common.js";
import { TOOL_TEXT } from "../prompts/system.js";

export type ToolInput = Input & {
  faqs: { question: string; answer: string }[];
};
export function define<T extends z.ZodObject>(
  name: keyof typeof TOOL_TEXT,
  schema: T,
  run: (
    x: ToolInput,
    data: z.output<T>,
  ) => Promise<Reply | { catalog: object[] }>,
) {
  const parametersJsonSchema = z.toJSONSchema(schema);
  delete parametersJsonSchema.$schema;
  return {
    declaration: { name, description: TOOL_TEXT[name], parametersJsonSchema },
    async execute(x: ToolInput, args: unknown) {
      return await run(x, schema.parse(args));
    },
  };
}
