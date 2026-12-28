import { pino } from "pino";
export const logger = pino({ base: undefined });
export function masked(phone: string) {
  return "91XXXXXX" + phone.slice(-4);
}
