import { z } from "zod";
import { define } from "./define.js";
import { done } from "../../flows/common.js";
export const compareBikes = define(
  "compareBikes",
  z.strictObject({ ids: z.array(z.string()).min(1).max(2) }),
  async (x, { ids }) => {
    const models = (await x.db.models()).filter((m) => ids.includes(m.id));
    if (models.length !== ids.length) throw Error("Unknown model");
    const cards = models.map((m) => {
      const lines = Object.entries(m.specs ?? {})
        .filter(
          ([key, value]) =>
            !/(stock|price|offer|discount|emi|available)/i.test(key) &&
            ["string", "number", "boolean"].includes(typeof value),
        )
        .map(([key, value]) => key + " — " + String(value));
      return m.name + "\n" + (lines.join("\n") || x.t.empty).slice(0, 400);
    });
    return done(x.t, cards.join("\n\n"));
  },
);
