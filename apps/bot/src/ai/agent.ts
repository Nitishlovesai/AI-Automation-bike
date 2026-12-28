import type { Input, Reply } from "../flows/common.js";
import { chat, type Chat, type Turn } from "./llm.js";
import { system } from "./prompts/system.js";
import { getBikeModels } from "./tools/getBikeModels.js";
import { getBikePrice } from "./tools/getBikePrice.js";
import { getCustomerVehicles } from "./tools/getCustomerVehicles.js";
import { getFreeServiceSlots } from "./tools/getFreeServiceSlots.js";
import { getServiceStatus } from "./tools/getServiceStatus.js";
import { requestHandover } from "./tools/requestHandover.js";
import { answerFaq } from "./tools/answerFaq.js";
import { createLead } from "./tools/createLead.js";
import { startFlowTool } from "./tools/startFlow.js";
import { compareBikes } from "./tools/compareBikes.js";

export const tools = [
  getBikeModels,
  getBikePrice,
  getCustomerVehicles,
  getFreeServiceSlots,
  getServiceStatus,
  requestHandover,
  answerFaq,
  createLead,
  startFlowTool,
  compareBikes,
];
function privateText(value: string) {
  return value
    .replace(/\S+@\S+/g, "[email]")
    .replace(/\+?\d(?:[ ().-]*\d){9,}/g, "[phone]")
    .replace(/\b[a-z]{2}[ -]?\d{1,2}[ -]?[a-z]{1,3}[ -]?\d{4}\b/gi, "[vehicle]")
    .slice(0, 1000);
}
export async function agent(x: Input, invoke: Chat = chat): Promise<Reply> {
  const [faqs, bikes, history] = await Promise.all([
    x.db.faqs(),
    x.db.vehicles(x.id),
    x.db.history(x.id),
  ]);
  const prompt = system(
    x.lang,
    faqs,
    bikes.map((b) => b.model ?? null),
  );
  const recent = history.slice(-10).map((row) => ({
    direction: row.direction,
    text: privateText(row.body ?? ""),
  }));
  const turns: Turn[] = [
    {
      role: "user",
      parts: [
        { text: JSON.stringify({ recent, request: privateText(x.value) }) },
      ],
    },
  ];
  for (let round = 0; round < 3; round++) {
    const { content, call } = await invoke(
      prompt,
      turns,
      tools.map((t) => t.declaration),
    );
    const tool = tools.find((t) => t.declaration.name === call.name);
    if (!tool) throw Error("Unknown tool");
    const result = await tool.execute({ ...x, faqs }, call.args);
    if ("body" in result) return result;
    turns.push(content, {
      role: "user",
      parts: [
        {
          functionResponse: { name: call.name, id: call.id, response: result },
        },
      ],
    });
  }
  throw Error("Gemini tool limit");
}
