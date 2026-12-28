import { z } from "zod";
import { define } from "./define.js";
import { done } from "../../flows/common.js";
export const getCustomerVehicles = define(
  "getCustomerVehicles",
  z.strictObject({}),
  async (x) => {
    const bikes = await x.db.vehicles(x.id);
    return done(
      x.t,
      bikes
        .map((b) => [b.model, b.registration].filter(Boolean).join(" "))
        .join("\n")
        .slice(0, 1000) || x.t.empty,
    );
  },
);
