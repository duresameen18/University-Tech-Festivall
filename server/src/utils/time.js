import { EVENT_RULES, TIMEZONE_OFFSET } from "../config/constants.js";

const DAY_MS = 86_400_000;

/** Draft | Upcoming | Open | Closed, derived from the festival clock (never the real clock). */
export function eventState(event, clock) {
  if (!event.published) return "Draft";
  const now = new Date(clock).getTime();
  if (now < new Date(event.opensAt).getTime()) return "Upcoming";
  if (now < new Date(event.closesAt).getTime()) return "Open";
  return "Closed";
}

export const isOpen = (event, clock) => eventState(event, clock) === "Open";

/** Strict inequalities: windows that only touch at a boundary do not overlap. */
export function overlaps(aStart, aEnd, bStart, bEnd) {
  return new Date(aStart) < new Date(bEnd) && new Date(bStart) < new Date(aEnd);
}

/** [start, end) of the three festival calendar days in Pakistan time. */
export function festivalWindow(firstDate) {
  const start = new Date(`${firstDate}T00:00:00${TIMEZONE_OFFSET}`);
  return { start, end: new Date(start.getTime() + EVENT_RULES.FESTIVAL_DAYS * DAY_MS) };
}
