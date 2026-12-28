import { z } from "zod";
import type { Showroom } from "../services/showroom.js";
import type {
  Choice,
  InboundMessage,
  Language,
  Session,
  Reason,
} from "../whatsapp/types.js";
import { TEXT } from "../i18n/index.js";
import { STAFF_BUTTON } from "./handover.js";
import { FLOWS } from "../../../../packages/shared/src/constants.js";
export type Flow = (typeof FLOWS)[number];
export type Reply = {
  body: string;
  choices: Choice[];
  session: Session;
  pause?: Reason;
  list?: boolean;
};
export type Data = Record<string, string>;
export type Input = {
  db: Showroom;
  id: string;
  m: InboundMessage;
  lang: Language;
  t: typeof TEXT.en;
  step: string;
  data: Data;
  pick: string;
  value: string;
};
export const EMPTY: Session = { flow: null, step: null, data: {} };
export function choice(id: string, title: string) {
  return { id, title: title.trim().slice(0, 24) };
}
export function done(t: Input["t"], body: string, pause?: Reason): Reply {
  return {
    body,
    session: EMPTY,
    pause,
    choices: pause
      ? []
      : [choice("menu", t.home), choice(STAFF_BUTTON, t.staff)],
  };
}
export function ask(
  flow: Flow,
  step: string,
  data: Data,
  body: string,
  choices: Choice[] = [],
): Reply {
  return { body, choices, session: { flow, step, data } };
}
export function page(
  x: Input,
  flow: Flow,
  step: string,
  data: Data,
  body: string,
  rows: Choice[],
): Reply {
  if (!rows.length) return done(x.t, x.t.empty);
  const offset =
    x.pick === "more" && x.step === step ? Number(x.data.offset ?? 0) + 9 : 0;
  const start = offset < rows.length ? offset : 0;
  const choices = rows.slice(start, start + 9);
  if (rows.length > 9) choices.push(choice("more", x.t.more));
  return {
    ...ask(flow, step, { ...data, offset: String(start) }, body, choices),
    list: true,
  };
}
export function input(
  db: Showroom,
  id: string,
  m: InboundMessage,
  lang: Language,
  session: Session,
): Input {
  return {
    db,
    id,
    m,
    lang,
    t: TEXT[lang],
    step: session.step ?? "",
    data: z.record(z.string(), z.string()).parse(session.data),
    pick: m.replyId ?? "",
    value: m.type === "text" || m.type === "image" ? m.body.trim() : "",
  };
}
