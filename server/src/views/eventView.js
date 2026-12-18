import { eventState } from "../utils/time.js";

/**
 * Event as shown to clients. `stats` = { occupancy, queueSize };
 * `myStatus` is the signed-in participant's active entry status, if any.
 */
export function eventView(event, clock, { stats, myStatus } = {}) {
  const view = {
    id: String(event._id),
    code: event.code,
    title: event.title,
    description: event.description,
    format: event.format,
    capacity: event.capacity,
    fee: event.fee,
    opensAt: event.opensAt,
    closesAt: event.closesAt,
    published: event.published,
    organizer: event.organizer?.name ? { id: String(event.organizer._id), name: event.organizer.name } : { id: String(event.organizer) },
    state: eventState(event, clock),
  };
  if (stats) {
    view.occupancy = stats.occupancy;
    view.vacancies = Math.max(0, event.capacity - stats.occupancy);
    view.queueSize = stats.queueSize;
  }
  if (myStatus !== undefined) view.myStatus = myStatus;
  return view;
}
