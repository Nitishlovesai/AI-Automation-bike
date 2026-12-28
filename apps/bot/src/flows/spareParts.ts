import { ask, choice, done, type Input, type Data } from "./common.js";
export async function spareParts(x: Input) {
  const { t, m, step, pick } = x;
  const data: Data = { ...x.data };
  if (m.mediaId) data.photo = m.mediaId;
  const value = x.value.length <= 150 ? x.value : "";
  if (!step || step === "part") {
    if ((step || m.mediaId) && value) data.part = value;
    if (!data.part) return ask("parts", "part", data, t.partName);
  }
  if (step === "model" && value) data.model = value;
  if (!data.model) return ask("parts", "model", data, t.partModel);
  if (!data.photo && pick !== "skip")
    return ask("parts", "photo", data, t.photo, [choice("skip", t.skip)]);
  await x.db.part(x.id, data.part, data.model, data.photo);
  return done(t, t.partDone);
}
