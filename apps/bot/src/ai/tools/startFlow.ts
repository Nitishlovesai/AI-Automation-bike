import { z } from "zod";
import { define } from "./define.js";
import { FLOWS } from "../../../../../packages/shared/src/constants.js";
import { startFlow } from "../../flows/mainMenu.js";
export const startFlowTool = define(
  "startFlow",
  z.strictObject({ flow: z.enum(FLOWS) }),
  async (x, { flow }) => await startFlow(x, flow),
);
