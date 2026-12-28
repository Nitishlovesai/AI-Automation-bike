import { z } from "zod";
import { define } from "./define.js";
import { done } from "../../flows/common.js";
const commercial =
  /₹|\b(rs|inr|price|cost|stock|discount|offer|emi|valuation|slots?|availability|service status|on.road|ex.showroom|daam|keemat|kimat|milegi|rupaye)\b|कीमत|क़ीमत|रुपये|छूट|स्टॉक|ऑफर|ईएमआई|स्लॉट/iu;
export const answerFaq = define(
  "answerFaq",
  z.strictObject({
    index: z.number().int().nonnegative(),
    translation: z.string().max(1000).optional(),
  }),
  async (x, args) => {
    const faq = x.faqs[args.index];
    if (
      !faq ||
      [x.value, faq.question, faq.answer, args.translation ?? ""].some((t) =>
        commercial.test(t),
      )
    )
      throw Error("Needs live lookup");
    const answer =
      x.lang === "en" ? faq.answer : args.translation?.trim() || faq.answer;
    const numbers = (s: string) => s.match(/\d+/g)?.join("|");
    if (numbers(answer) !== numbers(faq.answer) || answer.length > 1024)
      throw Error("Invalid FAQ translation");
    return done(x.t, answer);
  },
);
