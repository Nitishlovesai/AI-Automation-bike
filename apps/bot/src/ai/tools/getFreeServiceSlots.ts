import { z } from "zod";
import { define } from "./define.js";
import { choice, done } from "../../flows/common.js";
import { displayDate } from "../../utils/dates.js";
export const getFreeServiceSlots = define(
  "getFreeServiceSlots",
  z.strictObject({}),
  async (x) => {
    const slots = await x.db.slots();
    const reply = done(
      x.t,
      slots.length
        ? slots
            .slice(0, 10)
            .map(
              (s) =>
                displayDate(s.slot_date) +
                " " +
                s.start_time.slice(0, 5) +
                " IST",
            )
            .join("\n")
        : x.t.empty,
    );
    if (slots.length)
      reply.choices.unshift(choice("start:service", x.t.service));
    return reply;
  },
);
