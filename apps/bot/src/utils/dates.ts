export function ist(now = new Date()) {
  const local = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
    dateStyle: "short",
    timeStyle: "medium",
  }).format(now);
  const [date, time] = local.split(" ");
  return { date, time };
}
export function displayDate(date: string) {
  return date.split("-").reverse().join("-");
}
