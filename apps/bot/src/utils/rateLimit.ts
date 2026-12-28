const MINUTE = 60000;
const MAX_REPLIES = 20;
export function createLimiter() {
  const windows = new Map<string, { end: number; count: number }>();
  let cleanup = 0;
  return (phone: string, now = Date.now()) => {
    if (now >= cleanup) {
      for (const [key, value] of windows)
        if (value.end <= now) windows.delete(key);
      cleanup = now + MINUTE;
    }
    let current = windows.get(phone);
    if (!current || current.end <= now) {
      current = { end: now + MINUTE, count: 0 };
      windows.set(phone, current);
    }
    return ++current.count <= MAX_REPLIES;
  };
}
