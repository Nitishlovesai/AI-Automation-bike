import { z } from "zod";
import { define } from "./define.js";
export const getBikeModels = define(
  "getBikeModels",
  z.strictObject({}),
  async (x) => {
    const models = await x.db.models();
    const catalog = [];
    for (const model of models) {
      const variants = (await x.db.variants(model.id)).map((v) => ({
        id: v.id,
        name: v.variant_name,
      }));
      catalog.push({ id: model.id, name: model.name, variants });
    }
    return { catalog };
  },
);
