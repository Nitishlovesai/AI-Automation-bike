import { choice, done, page, type Input, type Reply } from "./common.js";
import type { Showroom } from "../services/showroom.js";
type Variant = Awaited<ReturnType<Showroom["variants"]>>[number];
export async function quote(x: Input, name: string, v: Variant) {
  const { t } = x;
  const money = (amount: number | null) =>
    amount === null ? t.onRequest : "₹" + amount.toLocaleString("en-IN");
  const offers = await x.db.offers(v.model_id, v.id);
  const lines = [
    name + " · " + v.variant_name,
    t.price + " " + money(v.ex_showroom_price_inr),
    t.road + " " + money(v.approx_on_road_price_inr),
    t.disclaimer,
  ];
  if (v.colors.length) lines.push(t.colors + " — " + v.colors.join(", "));
  for (const o of offers) lines.push(o.title + " — " + o.description);
  return lines.join("\n").slice(0, 1000);
}
export async function newBikeEnquiry(x: Input, ride = false): Promise<Reply> {
  const { t, db, step, pick, data } = x;
  const models = await db.models();
  const model = models.find(
    (m) => m.id === (step === "model" ? pick : data.model),
  );
  if (!model)
    return page(
      x,
      ride ? "ride" : "bike",
      "model",
      {},
      t.model,
      models.map((m) => choice(m.id, m.name)),
    );
  const variants = await db.variants(model.id);
  const v =
    step === "variant" ? variants.find((v) => v.id === pick) : undefined;
  if (!v)
    return page(
      x,
      "bike",
      "variant",
      { model: model.id },
      t.variant,
      variants.map((v) => choice(v.id, v.variant_name)),
    );
  await db.lead(x.id, {
    interested_model_id: model.id,
    interested_variant_id: v.id,
  });
  const reply = done(t, await quote(x, model.name, v));
  reply.choices.unshift(choice("start:ride", t.ride));
  return reply;
}
