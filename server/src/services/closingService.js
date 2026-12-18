import Entry from "../models/Entry.js";
import Event from "../models/Event.js";
import Invitation from "../models/Invitation.js";
import Team from "../models/Team.js";
import { ENTRY_STATUS, INVITATION_STATUS, NOTICE } from "../config/constants.js";
import { notify } from "./notificationService.js";

/**
 * Applies every closing time crossed when the festival clock moves from `from`
 * to `to` (exclusive, inclusive], in closing order. At each closing, waiting
 * entries expire, their teams unlock, pending invitations expire and
 * confirmations stand. Must run inside runExclusive().
 */
export async function processClosings(from, to) {
  const closing = (
    await Event.find({ published: true, closesAt: { $gt: from, $lte: to } })
  ).sort((a, b) => a.closesAt - b.closesAt || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));

  for (const event of closing) {
    const at = event.closesAt;
    const waiting = await Entry.find({ event: event._id, status: ENTRY_STATUS.WAITING });

    for (const entry of waiting) {
      entry.status = ENTRY_STATUS.EXPIRED;
      entry.endedAt = at;
      await entry.save();
      if (entry.team) await Team.updateOne({ _id: entry.team }, { locked: false });
      await notify(entry.roster.map((m) => m.user), { action: NOTICE.WAITING_EXPIRED, event, entry, at });
    }

    await Invitation.updateMany(
      { event: event._id, status: INVITATION_STATUS.PENDING },
      { status: INVITATION_STATUS.EXPIRED, respondedAt: at }
    );
  }
  return closing.map((event) => event.code);
}
