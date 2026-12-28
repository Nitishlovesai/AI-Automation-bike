import { z } from "zod";
import { define } from "./define.js";
import { done } from "../../flows/common.js";
export const requestHandover = define(
  "requestHandover",
  z.strictObject({
    reason: z.enum(["customer_request", "complaint", "bot_failure"]),
  }),
  async (x, { reason }) =>
    done(x.t, reason === "bot_failure" ? x.t.fallback : x.t.handover, reason),
);
