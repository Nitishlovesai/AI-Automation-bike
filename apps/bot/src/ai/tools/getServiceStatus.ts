import { z } from "zod";
import { define } from "./define.js";
import { startFlow } from "../../flows/mainMenu.js";
export const getServiceStatus = define(
  "getServiceStatus",
  z.strictObject({}),
  async (x) => {
    const bikes = await x.db.vehicles(x.id);
    if (bikes.length !== 1) return await startFlow(x, "status");
    const status = await x.db.status(x.id, bikes[0].id);
    return {
      body: status ? x.t.status + " — " + x.t[status] : x.t.empty,
      choices: [],
      session: { flow: null, step: null, data: {} },
    };
  },
);
