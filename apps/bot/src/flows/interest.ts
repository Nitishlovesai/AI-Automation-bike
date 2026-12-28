import { ask, choice, done, type Input } from "./common.js";
import { ist } from "../utils/dates.js";
export async function finance(x: Input) {
  const { t, pick, step, db, id, value } = x;
  if (step === "interest" && pick === "no") return done(t, t.menu);
  if (
    step === "down" &&
    (pick === "skip" || (value.length > 0 && value.length <= 120))
  ) {
    await db.lead(id, { finance_needed: true, finance_notes: value || null });
    return done(t, t.handover, "finance");
  }
  if (step === "down" || pick === "yes")
    return ask("finance", "down", {}, t.down, [choice("skip", t.skip)]);
  return ask("finance", "interest", {}, t.interest, [
    choice("yes", t.yes),
    choice("no", t.no),
  ]);
}
export async function exchange(x: Input) {
  const { t, step, data, value, db, id } = x;
  if (!step || (step === "oldModel" && (!value || value.length > 120)))
    return ask("exchange", "oldModel", {}, t.oldModel);
  if (step === "oldModel")
    return ask("exchange", "year", { model: value }, t.year);
  if (step === "year") {
    if (
      !/^[12]\d{3}$/.test(value) ||
      Number(value) > Number(ist().date.slice(0, 4))
    )
      return ask("exchange", "year", data, t.year);
    return ask("exchange", "km", { ...data, year: value }, t.km);
  }
  if (!/^\d{1,9}$/.test(value)) return ask("exchange", "km", data, t.km);
  await db.lead(id, {
    exchange_needed: true,
    exchange_details: {
      model: data.model,
      year: Number(data.year),
      km: Number(value),
    },
  });
  return done(t, t.handover, "exchange");
}
