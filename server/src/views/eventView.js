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
    state: event.status === "Canceled" ? "Canceled" : eventState(event, clock),
    status: event.status || "Active",
    venueId: event.venue ? String(event.venue._id || event.venue) : null,
    sessionDay: event.sessionDay,
    sessionStart: event.sessionStart,
    sessionEnd: event.sessionEnd,
    sessionVersion: event.sessionVersion || 0,
    judges: (event.judgeAssignments || []).map((j) => String(j._id || j)),
    judgeAssignmentsFixed: event.judgeAssignmentsFixed || false,
    attendanceOpen: event.attendanceOpen || false,
    attendanceFinal: event.attendanceFinal || false,
    publicationVersion: event.currentPublication || 0,
  };
  if (stats) {
    view.occupancy = stats.occupancy;
    view.vacancies = Math.max(0, event.capacity - stats.occupancy);
    view.queueSize = stats.queueSize;
  }
  if (myStatus !== undefined) view.myStatus = myStatus;
  return view;
}
