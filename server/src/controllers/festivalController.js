import Festival from "../models/Festival.js";
import Event from "../models/Event.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

export const getFestival = asyncHandler(async (_req, res) => {
  const festival = await Festival.findOne();
  res.json({ festival });
});
export const configureFestival = asyncHandler(async (req, res) => {
  const { title, firstDate, clock } = req.body;
  if (!title?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(firstDate || "") || !clock)
    return res.status(400).json({ message: "Festival title, first date and initial clock are required." });
  const parsed = new Date(clock);
  if (Number.isNaN(parsed.getTime())) return res.status(400).json({ message: "Invalid festival clock." });
  const dayBeforeMidnight = new Date(`${firstDate}T00:00:00+05:00`);
  if (!(parsed < dayBeforeMidnight)) return res.status(400).json({ message: "The initial clock must be before the first festival date." });
  const existing = await Festival.findOne();
  if (existing?.datesLocked && existing.firstDate !== firstDate)
    return res.status(400).json({ message: "Festival dates are locked after the first event publication." });
  if (existing && parsed < existing.clock) return res.status(400).json({ message: "Festival clock can only move forward. Use Advance Clock to update it." });
  const events = await Event.find();
  for (const e of events) {
    const first = new Date(`${firstDate}T00:00:00+05:00`);
    const last = new Date(first.getTime() + 3 * 86400000);
    if (e.opensAt < first || e.closesAt >= last) return res.status(400).json({ message: `Changing dates would invalidate event ${e.code}.` });
  }
  const festival = existing
    ? await Festival.findByIdAndUpdate(existing._id, { title: title.trim(), firstDate, clock: parsed }, { new: true, runValidators: true })
    : await Festival.create({ title: title.trim(), firstDate, clock: parsed });
  res.json({ festival });
});
export const advanceClock = asyncHandler(async (req, res) => {
  const festival = await Festival.findOne();
  if (!festival) return res.status(400).json({ message: "Configure the festival first." });
  const next = new Date(req.body.clock);
  if (Number.isNaN(next.getTime()) || next <= festival.clock) return res.status(400).json({ message: "Clock must advance to a later date and time." });
  festival.clock = next;
  await festival.save();
  res.json({ festival });
});
