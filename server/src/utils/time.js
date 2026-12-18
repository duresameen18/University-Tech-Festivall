export const TZ = "Asia/Karachi";
export function dateKey(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw new Error("Invalid date/time.");
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit"
  }).format(d);
}
export function eventState(event, clock) {
  if (!event.published) return "Draft";
  const now = new Date(clock).getTime();
  if (now < new Date(event.opensAt).getTime()) return "Upcoming";
  if (now < new Date(event.closesAt).getTime()) return "Open";
  return "Closed";
}
export function overlaps(aStart, aEnd, bStart, bEnd) {
  // Strict inequalities mean touching at the boundary is not overlap.
  return new Date(aStart) < new Date(bEnd) && new Date(bStart) < new Date(aEnd);
}
