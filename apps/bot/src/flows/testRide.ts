import { choice, done, page, type Input } from "./common.js";
import { newBikeEnquiry } from "./newBikeEnquiry.js";
import { displayDate } from "../utils/dates.js";
export async function testRide(x: Input) {
  const { db, id, t, step, data, pick } = x;
  const model = step === "model" ? pick : data.model;
  if (!model || !(await db.models()).some((m) => m.id === model))
    return await newBikeEnquiry(x, true);
  const slots = await db.rides();
  const dates = [...new Set(slots.map((s) => s.date))];
  const date = step === "date" ? pick : data.date;
  if (!dates.includes(date))
    return page(
      x,
      "ride",
      "date",
      { model },
      t.rideDate,
      dates.map((d) => choice(d, displayDate(d))),
    );
  const times = slots.filter((s) => s.date === date);
  if (step !== "time" || !times.some((s) => s.time === pick))
    return page(
      x,
      "ride",
      "time",
      { model, date },
      t.rideTime,
      times.map((s) => choice(s.time, s.time)),
    );
  const saved = await db.ride(id, model, date, pick);
  return done(
    t,
    saved
      ? t.rideDone + "\n" + displayDate(date) + " " + pick + " IST"
      : t.unavailable,
  );
}
