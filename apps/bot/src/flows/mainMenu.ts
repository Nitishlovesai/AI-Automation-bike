import { FLOWS } from "../../../../packages/shared/src/constants.js";
import {
  EMPTY,
  choice,
  done,
  type Flow,
  type Input,
  type Reply,
} from "./common.js";
import { STAFF_BUTTON, handoverReason } from "./handover.js";
import { newBikeEnquiry } from "./newBikeEnquiry.js";
import { testRide } from "./testRide.js";
import { serviceBooking } from "./serviceBooking.js";
import { serviceStatus } from "./serviceStatus.js";
import { spareParts } from "./spareParts.js";
import { finance, exchange } from "./interest.js";

const handlers = {
  bike: newBikeEnquiry,
  ride: testRide,
  service: serviceBooking,
  status: serviceStatus,
  parts: spareParts,
  finance,
  exchange,
};
export function mainMenu(x: Input): Reply {
  const { t } = x;
  return {
    body: t.menu,
    list: true,
    session: EMPTY,
    choices: [
      ...FLOWS.map((f) => choice("start:" + f, t[f])),
      choice("faq", t.faq),
      choice(STAFF_BUTTON, t.staff),
    ],
  };
}
export async function startFlow(x: Input, flow: Flow) {
  return await handlers[flow]({
    ...x,
    data: {},
    step: "",
    pick: "",
    value: x.m.mediaId ? x.value : "",
  });
}
export async function route(
  x: Input,
  current: string | null,
  agent: (x: Input) => Promise<Reply>,
) {
  const { m, t, pick } = x;
  const reason = handoverReason(m);
  if (reason === "customer_request" || reason === "complaint")
    return done(t, t.handover, reason);
  if (
    pick === "menu" ||
    /^(menu|main menu|cancel|मेन्यू|रद्द)$/iu.test(x.value)
  )
    return mainMenu(x);
  if (pick === "faq") return done(t, t.ask);
  const selected = FLOWS.find((f) => pick === "start:" + f);
  if (selected) return await startFlow(x, selected);
  const active = FLOWS.find((f) => f === current);
  if (active) return await handlers[active](x);
  if (reason === "finance" || reason === "exchange")
    return await startFlow(x, reason);
  if (m.type === "image") return await startFlow(x, "parts");
  if (
    m.type !== "text" ||
    /^(hi|hey|hello|namaste|नमस्ते|हेलो|help|मदद चाहिए|start)[!. ]*$/iu.test(
      x.value,
    )
  )
    return mainMenu(x);
  return await agent(x);
}
