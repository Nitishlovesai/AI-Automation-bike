import type { Language } from "../whatsapp/types.js";
export function detectLanguage(
  text: string,
  previous: Language = "en",
): Language {
  if (/[\u0900-\u097f]/u.test(text)) return "hi";
  if (
    /\b(kya|hai|hain|chahiye|chahie|milega|karna|karo|baat|mujhe|batao|kitna|kab|kaise|namaste|bhai|nahi|karni|karwa|karani|kijiye|kitne|shikayat)\b/i.test(
      text,
    )
  )
    return "hinglish";
  return /[a-z]/i.test(text) ? "en" : previous;
}
export function isStop(text: string) {
  return /^(?:stop(?: all)?|unsubscribe|opt[ -]?out|band karo|band kar do|बंद करो|बन्द करो|बंद कर दो)[.!।]*$/iu.test(
    text.trim().replace(/\s+/g, " "),
  );
}
