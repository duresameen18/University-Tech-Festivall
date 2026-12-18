import Event from "../models/Event.js";
import Festival from "../models/Festival.js";
import { eventState, overlaps } from "../utils/time.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

async function currentFestival() {
  const f = await Festival.findOne();
  if (!f) throw Object.assign(new Error("Administrator must configure the festival first."), { status: 400 });
  return f;
}
function validateEvent(body) {
  if (!/^[A-Z0-9]+$/.test(body.code || "")) throw Object.assign(new Error("Event code must contain uppercase English letters and digits only."), { status: 400 });
  if (!body.title?.trim() || !body.description?.trim()) throw Object.assign(new Error("Title and description cannot be blank."), { status: 400 });
  if (!["Workshop", "Competition"].includes(body.format)) throw Object.assign(new Error("Choose Workshop or Competition."), { status: 400 });
  if (!Number.isInteger(Number(body.capacity)) || body.capacity < 1 || body.capacity > 28) throw Object.assign(new Error("Capacity must be a whole number from 1 to 28."), { status: 400 });
  if (!Number.isInteger(Number(body.fee)) || body.fee < 0 || body.fee > 4500) throw Object.assign(new Error("Fee must be whole rupees from PKR 0 to 4,500."), { status: 400 });
  if (!body.opensAt || !body.closesAt || new Date(body.opensAt) >= new Date(body.closesAt)) throw Object.assign(new Error("Opening must precede closing."), { status: 400 });
}
async function checkWorkshopLimit(candidate, ignoreId = null) {
  if (candidate.format !== "Workshop") return;
  const published = await Event.find({ published: true, format: "Workshop", fee: candidate.fee, ...(ignoreId ? { _id: { $ne: ignoreId } } : {}) });
  const points = [new Date(candidate.opensAt).getTime(), new Date(candidate.closesAt).getTime()];
  const boundaries = [...new Set([...published.flatMap(e => [e.opensAt.getTime(), e.closesAt.getTime()]), ...points])].sort((a,b)=>a-b);
  for (const t of boundaries) {
    if (t >= points[0] && t < points[1]) {
      const count = published.filter(e => e.opensAt.getTime() <= t && t < e.closesAt.getTime()).length;
      if (count >= 2) throw Object.assign(new Error("Publication rejected: two published workshops with this fee already have open registration windows during this period."), { status: 409 });
    }
  }
}
export const listEvents = asyncHandler(async (req, res) => {
  const festival = await currentFestival();
  let filter = req.user?.role === "Admin" ? {} : { published: true };
  if (req.query.mine === "true") {
    if (!req.user || !["Organizer","Admin"].includes(req.user.role)) return res.status(403).json({ message: "Organizer access required." });
    if (req.user.role !== "Admin") filter = { organizer: req.user._id };
  }
  const events = await Event.find(filter).populate("organizer", "name").sort({ closesAt: 1, code: -1 });
  const data = events.map(e => ({ ...e.toObject(), state: eventState(e, festival.clock) }));
  res.json({ events: data, clock: festival.clock });
});
export const getEvent = asyncHandler(async (req, res) => {
  const festival = await currentFestival();
  const event = await Event.findOne({ code: req.params.code }).populate("organizer", "name");
  if (!event) return res.status(404).json({ message: "Event not found." });
  if (!event.published && req.user?.role !== "Admin" && String(event.organizer._id) !== String(req.user?._id))
    return res.status(404).json({ message: "Event not found." });
  res.json({ event: { ...event.toObject(), state: eventState(event, festival.clock) } });
});
export const createEvent = asyncHandler(async (req, res) => {
  const f = await currentFestival(); validateEvent(req.body);
  if (new Date(req.body.opensAt) < new Date(`${f.firstDate}T00:00:00+05:00`) || new Date(req.body.closesAt) >= new Date(new Date(`${f.firstDate}T00:00:00+05:00`).getTime()+3*86400000))
    return res.status(400).json({ message: "Event window must be within the three festival calendar days." });
  const event = await Event.create({ ...req.body, code: req.body.code, organizer: req.user._id, published: false });
  res.status(201).json({ event });
});
export const updateEvent = asyncHandler(async (req, res) => {
  const f = await currentFestival(); const event = await Event.findOne({ code: req.params.code });
  if (!event) return res.status(404).json({ message: "Event not found." });
  if (req.user.role !== "Admin" && String(event.organizer) !== String(req.user._id)) return res.status(403).json({ message: "Only the event owner can edit it." });
  const state = eventState(event, f.clock);
  if (event.published && state === "Open") {
    event.title = req.body.title?.trim() || event.title;
    event.description = req.body.description?.trim() || event.description;
  } else {
    const body = { ...event.toObject(), ...req.body, code: event.code };
    validateEvent(body);
    if (new Date(body.opensAt) < new Date(`${f.firstDate}T00:00:00+05:00`) || new Date(body.closesAt) >= new Date(new Date(`${f.firstDate}T00:00:00+05:00`).getTime()+3*86400000))
      return res.status(400).json({ message: "Event window must be within the three festival calendar days." });
    Object.assign(event, req.body, { code: event.code });
    if (event.published) await checkWorkshopLimit(event, event._id);
  }
  await event.save(); res.json({ event });
});
export const setPublished = asyncHandler(async (req, res) => {
  const f = await currentFestival(); const event = await Event.findOne({ code: req.params.code });
  if (!event) return res.status(404).json({ message: "Event not found." });
  if (req.user.role !== "Admin" && String(event.organizer) !== String(req.user._id)) return res.status(403).json({ message: "Only the event owner can publish or unpublish it." });
  if (new Date(f.clock) >= event.opensAt) return res.status(400).json({ message: "Publishing or unpublishing is allowed only before opening." });
  if (req.body.published) await checkWorkshopLimit(event, event._id);
  event.published = Boolean(req.body.published);
  await event.save();
  if (event.published) { f.datesLocked = true; await f.save(); }
  res.json({ event, message: event.published ? "Event published." : "Event unpublished." });
});
