import Entry from "../models/Entry.js";
import Event from "../models/Event.js";
import Festival from "../models/Festival.js";
import { ACTIVE_STATUSES, ENTRY_STATUS, EVENT_RULES, FORMATS, ROLES } from "../config/constants.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { blockingMembers, confirmedCounts, waitingQueue } from "../services/allocationService.js";
import { badRequest, conflict, forbidden, notFound } from "../utils/httpError.js";
import { eventState, festivalWindow } from "../utils/time.js";
import { runExclusive } from "../utils/transaction.js";
import { entryView } from "../views/entryView.js";
import { eventView } from "../views/eventView.js";

// ── Helpers ──────────────────────────────────────────────────────────────

async function currentFestival() {
  const festival = await Festival.findOne();
  if (!festival) throw badRequest("The administrator must configure the festival first.");
  return festival;
}

const isOwner = (event, user) => String(event.organizer._id || event.organizer) === String(user?._id);
const canManage = (event, user) => user?.role === ROLES.ADMIN || isOwner(event, user);

function validateEventInput(body, festival) {
  if (!/^[A-Z0-9]+$/.test(body.code || "")) throw badRequest("Event code must contain uppercase English letters and digits only.");
  if (!body.title?.trim() || !body.description?.trim()) throw badRequest("Title and description cannot be blank.");
  if (!Object.values(FORMATS).includes(body.format)) throw badRequest("Choose Workshop or Competition.");
  const capacity = Number(body.capacity);
  if (!Number.isInteger(capacity) || capacity < EVENT_RULES.CAPACITY_MIN || capacity > EVENT_RULES.CAPACITY_MAX) {
    throw badRequest(`Capacity must be a whole number from ${EVENT_RULES.CAPACITY_MIN} to ${EVENT_RULES.CAPACITY_MAX}.`);
  }
  const fee = Number(body.fee);
  if (!Number.isInteger(fee) || fee < 0 || fee > EVENT_RULES.FEE_MAX) throw badRequest(`Fee must be whole rupees from PKR 0 to ${EVENT_RULES.FEE_MAX}.`);
  const opensAt = new Date(body.opensAt);
  const closesAt = new Date(body.closesAt);
  if (Number.isNaN(opensAt.getTime()) || Number.isNaN(closesAt.getTime()) || opensAt >= closesAt) throw badRequest("Opening must precede closing.");
  const { start, end } = festivalWindow(festival.firstDate);
  if (opensAt < start || closesAt >= end) throw badRequest("The event window must fall within the three festival days.");
}

/** At most two published workshops with the same fee may be open at any moment. */
async function assertWorkshopFeeLimit(candidate) {
  if (candidate.format !== FORMATS.WORKSHOP) return;
  const others = await Event.find({ _id: { $ne: candidate._id }, published: true, format: FORMATS.WORKSHOP, fee: candidate.fee });
  const from = candidate.opensAt.getTime();
  const to = candidate.closesAt.getTime();
  const instants = new Set([from, ...others.flatMap((e) => [e.opensAt.getTime(), e.closesAt.getTime()])]);
  for (const t of instants) {
    if (t < from || t >= to) continue;
    const openAtT = others.filter((e) => e.opensAt.getTime() <= t && t < e.closesAt.getTime()).length;
    if (openAtT >= EVENT_RULES.MAX_SAME_FEE_WORKSHOPS) {
      throw conflict("Two published workshops with this fee already have open registration during this period.");
    }
  }
}

/** Map eventId -> { occupancy, queueSize } from active entries. */
async function activeStats(eventIds) {
  const rows = await Entry.aggregate([
    { $match: { event: { $in: eventIds }, status: { $in: ACTIVE_STATUSES } } },
    { $group: { _id: { event: "$event", status: "$status" }, count: { $sum: 1 } } },
  ]);
  const stats = new Map(eventIds.map((id) => [String(id), { occupancy: 0, queueSize: 0 }]));
  for (const { _id, count } of rows) {
    const s = stats.get(String(_id.event));
    if (_id.status === ENTRY_STATUS.CONFIRMED) s.occupancy = count;
    else s.queueSize = count;
  }
  return stats;
}

/** Map eventId -> the participant's active entry status in that event. */
async function participantStatuses(user) {
  if (user?.role !== ROLES.PARTICIPANT) return null;
  const entries = await Entry.find({ "roster.user": user._id, status: { $in: ACTIVE_STATUSES } }).select("event status").lean();
  return new Map(entries.map((e) => [String(e.event), e.status]));
}

async function presentMany(events, clock, user) {
  const stats = await activeStats(events.map((e) => e._id));
  const mine = await participantStatuses(user);
  return events.map((event) =>
    eventView(event, clock, {
      stats: stats.get(String(event._id)),
      myStatus: mine ? mine.get(String(event._id)) || null : undefined,
    })
  );
}

async function findManageableEvent(code, user) {
  const event = await Event.findOne({ code: String(code).toUpperCase() });
  if (!event) throw notFound("Event not found.");
  if (!canManage(event, user)) throw forbidden("Only the event owner can manage this event.");
  return event;
}

// ── Handlers ─────────────────────────────────────────────────────────────

/** GET /api/events?mine=true — published events (or the organizer's own, drafts included). */
export const listEvents = asyncHandler(async (req, res) => {
  const festival = await currentFestival();
  let filter = req.user?.role === ROLES.ADMIN ? {} : { $or: [{ published: true }, { status: "Canceled" }] };
  if (req.query.mine === "true") {
    if (![ROLES.ORGANIZER, ROLES.ADMIN].includes(req.user?.role)) throw forbidden("Organizer access required.");
    if (req.user.role === ROLES.ORGANIZER) filter = { organizer: req.user._id };
  }
  const events = await Event.find(filter).populate("organizer", "name").sort({ closesAt: 1, code: 1 });
  res.json({ events: await presentMany(events, festival.clock, req.user), clock: festival.clock });
});

/** GET /api/events/:code — drafts are visible only to their owner and admins. */
export const getEvent = asyncHandler(async (req, res) => {
  const festival = await currentFestival();
  const event = await Event.findOne({ code: req.params.code.toUpperCase() }).populate("organizer", "name");
  if (!event || (!event.published && event.status !== "Canceled" && !canManage(event, req.user))) throw notFound("Event not found.");
  const [view] = await presentMany([event], festival.clock, req.user);
  res.json({ event: view, clock: festival.clock });
});

/** POST /api/events — organizers create draft events. */
export const createEvent = asyncHandler(async (req, res) => {
  const festival = await currentFestival();
  validateEventInput(req.body, festival);
  const { code, title, description, format, capacity, fee, opensAt, closesAt } = req.body;
  if (await Event.exists({ code })) throw conflict("An event with this code already exists.");
  const event = await Event.create({ code, title, description, format, capacity, fee, opensAt, closesAt, organizer: req.user._id, published: false });
  res.status(201).json({ event: eventView(event, festival.clock) });
});

/** PUT /api/events/:code — once registration has opened, only title and description may change. */
export const updateEvent = asyncHandler(async (req, res) => {
  const view = await runExclusive(async ({ festival }) => {
    const event = await findManageableEvent(req.params.code, req.user);
    if (event.status === "Canceled") throw badRequest("A canceled event cannot be reopened or edited.");
    const state = eventState(event, festival.clock);

    if (state === "Open" || state === "Closed") {
      if (req.body.title?.trim()) event.title = req.body.title.trim();
      if (req.body.description?.trim()) event.description = req.body.description.trim();
    } else {
      const fields = ["title", "description", "format", "capacity", "fee", "opensAt", "closesAt"];
      const next = { ...event.toObject(), ...Object.fromEntries(fields.filter((f) => f in req.body).map((f) => [f, req.body[f]])), code: event.code };
      validateEventInput(next, festival);
      fields.forEach((f) => { event[f] = next[f]; });
      if (event.published) await assertWorkshopFeeLimit(event);
    }
    await event.save();
    return eventView(event, festival.clock);
  });
  res.json({ event: view });
});

/** PATCH /api/events/:code/publish — publish or unpublish, only before opening. */
export const setPublished = asyncHandler(async (req, res) => {
  const publish = Boolean(req.body.published);
  const view = await runExclusive(async ({ festival }) => {
    const event = await findManageableEvent(req.params.code, req.user);
    if (event.status === "Canceled") throw badRequest("A canceled event cannot be reopened or republished.");
    if (festival.clock >= event.opensAt) throw badRequest("Publishing or unpublishing is allowed only before registration opens.");
    if (publish) await assertWorkshopFeeLimit(event);
    event.published = publish;
    await event.save();
    if (publish && !festival.datesLocked) await Festival.updateOne({ _id: festival._id }, { datesLocked: true });
    return eventView(event, festival.clock);
  });
  res.json({ event: view, message: publish ? "Event published." : "Event unpublished." });
});

/**
 * GET /api/events/:code/monitor — owner (or admin) inspection: capacity, occupancy,
 * vacancies, queue size, ordered claims with blocking members, rosters and statuses.
 */
export const monitorEvent = asyncHandler(async (req, res) => {
  const festival = await currentFestival();
  const event = await findManageableEvent(req.params.code, req.user);
  const [view] = await presentMany([event], festival.clock, null);

  const queue = await waitingQueue(event._id);
  const counts = await confirmedCounts(queue.flatMap((e) => e.roster.map((m) => m.user)));
  const claims = queue.map((entry, index) => ({ position: index + 1, ...entryView(entry, { blockingMembers: blockingMembers(entry, counts) }) }));

  const entries = await Entry.find({ event: event._id }).sort({ sequence: 1 });
  res.json({ event: view, claims, entries: entries.map((e) => entryView(e)) });
});
