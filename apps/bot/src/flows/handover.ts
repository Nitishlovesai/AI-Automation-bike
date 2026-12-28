import type { InboundMessage, Reason } from "../whatsapp/types.js";
export const STAFF_BUTTON = "request_staff";
export function handoverReason(m: InboundMessage): Reason | null {
  if (m.replyId === STAFF_BUTTON) return "customer_request";
  if (m.type !== "text") return null;
  const text = m.body.trim();
  if (/\b(complaint|complain|shikayat)\b|शिकायत/iu.test(text))
    return "complaint";
  if (/\b(exchange|trade[- ]?in)\b|एक्सचेंज/iu.test(text)) return "exchange";
  if (/\b(emi|finance|loan)\b|फाइनेंस|फाइनान्स|ईएमआई|लोन/iu.test(text))
    return "finance";
  if (
    /\b(talk to (?:a )?(?:human|staff|person|agent)|staff se baat|agent se baat|speak to (?:a )?(?:human|agent|staff)|human|representative)\b|स्टाफ से बात|इंसान से बात/iu.test(
      text,
    )
  )
    return "customer_request";
  return null;
}
