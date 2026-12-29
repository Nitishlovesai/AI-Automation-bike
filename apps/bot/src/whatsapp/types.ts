import type {
  Database,
  Json,
} from "../../../../packages/shared/src/db.types.js";
type Enums = Database["public"]["Enums"];
export type Language = Enums["language_code"];
export type Reason = Enums["pause_reason"];
export type Status = Enums["wa_status"];
export type InboundMessage = {
  id: string;
  phone: string;
  receivedAt: string;
  type: Enums["message_type"];
  body: string;
  replyId?: string;
  mediaId?: string;
};
export type Event =
  | { message: InboundMessage }
  | { id: string; status: Status; metaCode?: number };
export type Contact = {
  id: string;
  phone: string;
  preferred_language: Language;
  opted_in: boolean;
  opted_out_at: string | null;
  last_inbound_at: string | null;
  is_active: boolean;
  deleted_at: string | null;
};
export type Context = {
  customer: Contact;
  conversation: { id: string; bot_paused: boolean };
};
export type Session = {
  flow: string | null;
  step: string | null;
  data: NonNullable<Json>;
};
export type Outbound = {
  type: Enums["message_type"];
  body: string;
  payload: Json;
};
export type Choice = { id: string; title: string };
