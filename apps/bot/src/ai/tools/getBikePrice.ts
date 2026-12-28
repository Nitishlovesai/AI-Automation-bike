import { z } from "zod";
import { define } from "./define.js";
import { done } from "../../flows/common.js";
import { quote } from "../../flows/newBikeEnquiry.js";
export const getBikePrice = define(
  "getBikePrice",
  z.strictObject({ model: z.string().min(1), variant: z.string().min(1) }),
  async (x, args) => {
    const model = (await x.db.models()).find((m) => m.id === args.model);
    if (!model) throw Error("Unknown model");
    const variant = (await x.db.variants(model.id)).find(
      (v) => v.id === args.variant,
    );
    if (!variant) throw Error("Unknown variant");
    return done(x.t, await quote(x, model.name, variant));
  },
);
