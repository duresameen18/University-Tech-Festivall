import Entry from "../models/Entry.js";
import Event from "../models/Event.js";
import User from "../models/User.js";
import { ENTRY_ALLOWANCE, ENTRY_STATUS, FORMATS } from "../config/constants.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { submitEntry, withdrawEntry } from "../services/allocationService.js";
import { badRequest, notFound } from "../utils/httpError.js";
import { runExclusive } from "../utils/transaction.js";
import { entryView } from "../views/entryView.js";

/** GET /api/entries/mine — the participant's entry history and remaining allowance. */
export const myEntries = asyncHandler(async (req, res) => {
  const entries = await Entry.find({ "roster.user": req.user._id }).sort({ sequence: -1 });
  const confirmed = entries.filter((e) => e.status === ENTRY_STATUS.CONFIRMED).length;
  res.json({
    entries: entries.map((e) => entryView(e)),
    allowance: { limit: ENTRY_ALLOWANCE, confirmed, remaining: Math.max(0, ENTRY_ALLOWANCE - confirmed) },
  });
});

/** POST /api/entries { eventCode } — request a workshop place or join its waiting list. */
export const createWorkshopEntry = asyncHandler(async (req, res) => {
  const entry = await runExclusive(async ({ now, sequence }) => {
    const event = await Event.findOne({ code: String(req.body.eventCode || "").toUpperCase(), published: true });
    if (!event) throw notFound("Event not found.");
    if (event.format !== FORMATS.WORKSHOP) throw badRequest("Competitions are entered by a team captain from the team page.");
    const me = await User.findById(req.user._id);
    return submitEntry({ event, captain: me, members: [me], now, sequence });
  });
  res.status(201).json({ entry: entryView(entry) });
});

/** POST /api/entries/:id/withdraw { reason } — entrant, recorded captain or event owner. */
export const withdraw = asyncHandler(async (req, res) => {
  const entry = await runExclusive(async ({ now }) => {
    const found = await Entry.findById(req.params.id);
    if (!found) throw notFound("Entry not found.");
    return withdrawEntry({ entry: found, actor: req.user, reason: req.body.reason, now });
  });
  res.json({ entry: entryView(entry) });
});
