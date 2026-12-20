import Entry from "../models/Entry.js";
import Event from "../models/Event.js";
import Invitation from "../models/Invitation.js";
import Team from "../models/Team.js";
import {
  ACTIVE_STATUSES,
  DIVISION_RANK,
  ENTRY_ALLOWANCE,
  ENTRY_STATUS,
  INVITATION_STATUS,
  NOTICE,
} from "../config/constants.js";
import { badRequest, conflict, forbidden } from "../utils/httpError.js";
import { isOpen } from "../utils/time.js";
import { notify } from "./notificationService.js";
import Payment from "../models/Payment.js";

export function roundHalfUp(value) {
  return Math.floor(Number(value) + 0.5);
}

export function invoiceAmount(event, confirmedAt) {
  const fee = Number(event.fee || 0);
  const midpoint = new Date(event.opensAt).getTime() + (new Date(event.closesAt).getTime() - new Date(event.opensAt).getTime()) / 2;
  const discounted = new Date(confirmedAt).getTime() < midpoint;
  const charge = roundHalfUp(discounted ? fee * 0.8 : fee);
  return { originalFee: fee, discountPercent: discounted ? 20 : 0, charge };
}

/*
 * Place allocation rules: entering, withdrawing and promoting waiting claims.
 * Every exported mutation must run inside runExclusive() (utils/transaction.js).
 */

const memberIds = (entry) => entry.roster.map((member) => member.user);

/** Map of userId -> number of confirmed entries across the whole festival. */
export async function confirmedCounts(userIds) {
  const entries = await Entry.find({ status: ENTRY_STATUS.CONFIRMED, "roster.user": { $in: userIds } })
    .select("roster.user")
    .lean();
  const counts = new Map();
  for (const entry of entries) {
    for (const { user } of entry.roster) counts.set(String(user), (counts.get(String(user)) || 0) + 1);
  }
  return counts;
}

/** Roster members who have used their full allowance (they block a claim). */
export const blockingMembers = (entry, counts) =>
  entry.roster.filter((member) => (counts.get(String(member.user)) || 0) >= ENTRY_ALLOWANCE);

/** Waiting-list order: division C, A, B; then earliest request (sequence). */
export const byQueuePriority = (a, b) =>
  DIVISION_RANK[a.division] - DIVISION_RANK[b.division] || a.sequence - b.sequence;

export async function waitingQueue(eventId) {
  const queue = await Entry.find({ event: eventId, status: ENTRY_STATUS.WAITING });
  return queue.sort(byQueuePriority);
}

export const occupancyOf = (eventId) => Entry.countDocuments({ event: eventId, status: ENTRY_STATUS.CONFIRMED });

async function lockTeam(team, now) {
  await Team.updateOne({ _id: team._id }, { locked: true });
  await Invitation.updateMany(
    { team: team._id, status: INVITATION_STATUS.PENDING },
    { status: INVITATION_STATUS.EXPIRED, respondedAt: now }
  );
}

/**
 * Submits an entry for an open event.
 * `members` are User documents; `captain` is the workshop entrant or team captain.
 * A free place confirms the entry unless a member has reached the allowance (then
 * the request is declined); a full event puts it on the waiting list.
 */
export async function submitEntry({ event, team = null, captain, members, now, sequence }) {
  if (!isOpen(event, now)) throw badRequest(`${event.code} is not open for registration.`);

  const ids = members.map((member) => member._id);
  const duplicate = await Entry.exists({ event: event._id, status: { $in: ACTIVE_STATUSES }, "roster.user": { $in: ids } });
  if (duplicate) throw conflict(`Someone on this entry already has an active entry in ${event.code}.`);

  const hasVacancy = (await occupancyOf(event._id)) < event.capacity;
  if (hasVacancy) {
    const counts = await confirmedCounts(ids);
    const atLimit = members.filter((member) => (counts.get(String(member._id)) || 0) >= ENTRY_ALLOWANCE);
    if (atLimit.length) {
      throw conflict(`Request declined: ${atLimit.map((m) => m.name).join(", ")} already holds ${ENTRY_ALLOWANCE} confirmed entries.`);
    }
  }

  const status = hasVacancy ? ENTRY_STATUS.CONFIRMED : ENTRY_STATUS.WAITING;
  const invoice = hasVacancy ? invoiceAmount(event, now) : { originalFee: event.fee, discountPercent: 0, charge: 0 };
  const [entry] = await Entry.create([
    {
      sequence,
      event: event._id,
      eventCode: event.code,
      format: event.format,
      team: team?._id ?? null,
      teamName: team?.name ?? null,
      captain: captain._id,
      division: captain.division,
      roster: members.map((member) => ({ user: member._id, name: member.name, email: member.email })),
      status,
      submittedAt: now,
      confirmedAt: hasVacancy ? now : null,
      ...invoice,
      balance: hasVacancy ? invoice.charge : 0,
      invoiceStatus: hasVacancy && invoice.charge === 0 ? "Settled" : "Unpaid",
    },
  ]);

  if (team) await lockTeam(team, now);
  await notify(ids, {
    action: hasVacancy ? NOTICE.ENTRY_CONFIRMED : NOTICE.ENTRY_WAITING,
    event,
    entry,
    at: now,
  });
  return entry;
}

/**
 * Withdraws an active entry before closing. Allowed for the captain recorded on the
 * entry (the entrant, for workshops) or for the event owner, who must give a reason.
 */
export async function withdrawEntry({ entry, actor, reason, now }) {
  const event = await Event.findById(entry.event);
  if (!ACTIVE_STATUSES.includes(entry.status)) throw conflict("This entry is no longer active; nothing was changed.");
  if (!isOpen(event, now)) throw badRequest("Entries can be withdrawn only before registration closes.");

  const isCaptain = String(entry.captain) === String(actor._id);
  const isOwner = String(event.organizer) === String(actor._id);
  if (!isCaptain && !isOwner) throw forbidden("Only the entrant, the recorded captain or the event owner may withdraw this entry.");
  const cleanReason = (reason || "").trim();
  if (isOwner && !isCaptain && !cleanReason) throw badRequest("Event owners must give a reason for the withdrawal.");

  const releasesPlace = entry.status === ENTRY_STATUS.CONFIRMED;
  entry.status = ENTRY_STATUS.WITHDRAWN;
  entry.endedAt = now;
  entry.withdrawnBy = actor._id;
  entry.withdrawalReason = cleanReason || null;
  await entry.save();

  if (entry.status === ENTRY_STATUS.WITHDRAWN) {
    await Payment.updateMany(
      { entry: entry._id, status: "Pending" },
      { status: "Rejected", decidedAt: now, decidedBy: actor._id, reason: "Voided after withdrawal" }
    );
    const multiplier = isOwner ? 1 : 0.9;
    entry.refundEntitlement = roundHalfUp((entry.verifiedAmount || 0) * multiplier);
    entry.refundStillDue = Math.max(0, entry.refundEntitlement - (entry.refundedAmount || 0));
    entry.balance = 0;
    if (entry.refundEntitlement === 0) entry.invoiceStatus = "Refunded";
    await entry.save();
  }

  if (entry.team) await Team.updateOne({ _id: entry.team }, { locked: false });
  await notify(memberIds(entry), {
    action: NOTICE.ENTRY_WITHDRAWN,
    event,
    entry,
    at: now,
    detail: cleanReason ? `Reason: ${cleanReason}` : "",
  });

  if (releasesPlace) await settleWaitingClaims(now);
  return entry;
}

/**
 * Fills vacancies from waiting lists without displacing confirmations.
 * Open events with vacancies are served earliest closing time first, ties by
 * ascending event code (plain text comparison). Within an event the first claim
 * in queue order that no member blocks is promoted; blocked claims keep their place.
 * Repeats until no eligible claim remains for any vacancy.
 */
export async function settleWaitingClaims(now) {
  for (;;) {
    const openEvents = (
      await Event.find({ published: true, opensAt: { $lte: now }, closesAt: { $gt: now } })
    ).sort((a, b) => a.closesAt - b.closesAt || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));

    let promoted = false;
    for (const event of openEvents) {
      if ((await occupancyOf(event._id)) >= event.capacity) continue;
      const queue = await waitingQueue(event._id);
      if (!queue.length) continue;

      const counts = await confirmedCounts(queue.flatMap(memberIds));
      const claim = queue.find((entry) => blockingMembers(entry, counts).length === 0);
      if (!claim) continue;

      claim.status = ENTRY_STATUS.CONFIRMED;
      claim.confirmedAt = now;
      const invoice = invoiceAmount(event, now);
      claim.originalFee = invoice.originalFee;
      claim.discountPercent = invoice.discountPercent;
      claim.charge = invoice.charge;
      claim.balance = invoice.charge;
      claim.invoiceStatus = invoice.charge === 0 ? "Settled" : "Unpaid";
      await claim.save();
      await notify(memberIds(claim), { action: NOTICE.ENTRY_PROMOTED, event, entry: claim, at: now });
      promoted = true;
      break; // allowances changed: re-evaluate from the highest-priority event
    }
    if (!promoted) return;
  }
}
