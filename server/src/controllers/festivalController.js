import Event from "../models/Event.js";
import Festival from "../models/Festival.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { processClosings } from "../services/closingService.js";
import { badRequest } from "../utils/httpError.js";
import { festivalWindow } from "../utils/time.js";
import { runExclusive } from "../utils/transaction.js";

const festivalView = (f) => f && { title: f.title, firstDate: f.firstDate, clock: f.clock, datesLocked: f.datesLocked };

/** GET /api/festival — public. */
export const getFestival = asyncHandler(async (_req, res) => {
  res.json({ festival: festivalView(await Festival.findOne()) });
});

/**
 * PUT /api/festival — admin sets the title and first date. The clock is set only
 * when the festival is first created; afterwards it moves only via advanceClock,
 * so every crossed closing time is always processed.
 */
export const configureFestival = asyncHandler(async (req, res) => {
  const { title, firstDate, clock } = req.body;
  if (!title?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(firstDate || "")) throw badRequest("Festival title and first date are required.");
  const { start, end } = festivalWindow(firstDate);
  const existing = await Festival.findOne();

  if (!existing) {
    const initial = new Date(clock);
    if (Number.isNaN(initial.getTime())) throw badRequest("Provide a valid initial festival clock.");
    if (initial >= start) throw badRequest("The initial clock must be before the first festival date.");
    const festival = await Festival.create({ title: title.trim(), firstDate, clock: initial });
    return res.status(201).json({ festival: festivalView(festival) });
  }

  if (existing.datesLocked && existing.firstDate !== firstDate) throw badRequest("Festival dates are locked after the first event publication.");
  const outside = await Event.findOne({ $or: [{ opensAt: { $lt: start } }, { closesAt: { $gte: end } }] });
  if (outside) throw badRequest(`Changing dates would invalidate event ${outside.code}.`);

  existing.title = title.trim();
  existing.firstDate = firstDate;
  await existing.save();
  res.json({ festival: festivalView(existing) });
});

/** PATCH /api/festival/clock — admin advances the clock; crossed closings take effect. */
export const advanceClock = asyncHandler(async (req, res) => {
  const next = new Date(req.body.clock);
  const result = await runExclusive(async ({ festival }) => {
    if (Number.isNaN(next.getTime()) || next <= festival.clock) throw badRequest("The clock must advance to a later date and time.");
    const closed = await processClosings(festival.clock, next);
    await Festival.updateOne({ _id: festival._id }, { clock: next });
    return { festival: festivalView({ ...festival.toObject(), clock: next }), closedEvents: closed };
  });
  res.json(result);
});
