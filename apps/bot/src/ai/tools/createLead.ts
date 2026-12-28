import { z } from "zod";
import { define } from "./define.js";
import { startFlow } from "../../flows/mainMenu.js";
export const createLead = define(
  "createLead",
  z.strictObject({}),
  async (x) => {
    await x.db.lead(x.id);
    return await startFlow(x, "bike");
  },
);
