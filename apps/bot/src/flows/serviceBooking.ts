import { choice, done, page, type Input } from "./common.js";
import { selectVehicle } from "./serviceStatus.js";
import { ENUMS } from "../../../../packages/shared/src/constants.js";
import { displayDate } from "../utils/dates.js";
export async function serviceBooking(x: Input) {
  const { step, data, pick, t, db } = x;
  const vehicle = await selectVehicle(x, "service");
  if (typeof vehicle !== "string") return vehicle;
  const kind = ENUMS.service_type.find(
    (k) => k === (step === "kind" ? pick : data.kind),
  );
  if (!kind)
    return page(
      x,
      "service",
      "kind",
      { vehicle },
      t.kind,
      ENUMS.service_type.map((k) => choice(k, t[k])),
    );
  const slots = await db.slots();
  const label = (s: (typeof slots)[number]) =>
    displayDate(s.slot_date) + " " + s.start_time.slice(0, 5);
  const slot = step === "slot" ? slots.find((s) => s.id === pick) : undefined;
  if (!slot)
    return page(
      x,
      "service",
      "slot",
      { vehicle, kind },
      step === "slot" && pick !== "more" ? t.unavailable : t.slot,
      slots.map((s) => choice(s.id, label(s))),
    );
  const status = await db.book(x.id, vehicle, slot.id, kind);
  return done(
    t,
    t[status] + (status === "booked" ? "\n" + label(slot) + " IST" : ""),
  );
}
