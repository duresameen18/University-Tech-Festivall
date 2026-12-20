import Entry from "../models/Entry.js";
import Event from "../models/Event.js";
import Festival from "../models/Festival.js";
import Venue from "../models/Venue.js";
import Payment from "../models/Payment.js";
import Refund from "../models/Refund.js";
import Evaluation from "../models/Evaluation.js";
import Ranking from "../models/Ranking.js";
import Appeal from "../models/Appeal.js";
import Audit from "../models/Audit.js";
import Idempotency from "../models/Idempotency.js";
import User from "../models/User.js";
import { ENTRY_STATUS, FORMATS, ROLES } from "../config/constants.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { badRequest, conflict, forbidden, notFound } from "../utils/httpError.js";
import { runExclusive } from "../utils/transaction.js";
import { overlaps, festivalWindow } from "../utils/time.js";
import { notify } from "../services/notificationService.js";
import { settleWaitingClaims, roundHalfUp as allocationRound } from "../services/allocationService.js";

const actorName = (u) => u ? { id: String(u._id), name: u.name || null, role: u.role || null } : "System";
const memberIds = (entry) => entry.roster.map((m) => m.user);

async function audit({ event = null, action, actor, at, before, after, details, idempotencyKey }) {
  await Audit.create({ event, action, actor: actorName(actor), at, before, after, details, idempotencyKey });
}

async function idempotent(req, operation, work) {
  const key = req.headers["x-idempotency-key"] || req.body.idempotencyKey;
  if (key) {
    const old = await Idempotency.findOne({ key });
    if (old) {
      if (old.operation !== operation) throw conflict("This transaction ID or idempotency key was reused for a different operation.");
      return { replay: true, value: old.response };
    }
  }
  const value = await work();
  if (key) await Idempotency.create({ key, operation, response: value });
  return { replay: false, value };
}

function halfUp(n) { return Math.floor(Number(n) + 0.5); }

export const listVenues = asyncHandler(async (_req, res) => {
  res.json({ venues: await Venue.find().sort({ code: 1 }) });
});

export const upsertVenue = asyncHandler(async (req, res) => {
  const result = await runExclusive(async ({ now }) => {
    const code = String(req.params.code || req.body.code || "").trim().toUpperCase();
    if (!/^[A-Z0-9]+$/.test(code)) throw badRequest("Venue code must contain uppercase English letters and digits only.");
    if (!req.body.name?.trim()) throw badRequest("Venue name is required.");
    const seats = Number(req.body.seats);
    if (!Number.isInteger(seats) || seats < 1) throw badRequest("Venue seat count must be a positive whole number.");

    let venue = await Venue.findOne({ code });
    if (!venue) venue = await Venue.create({ code, name: req.body.name.trim(), seats });
    else if (req.method === "POST") {
      throw conflict("A venue with this code already exists.");
    } else {
      if (seats < venue.seats) {
        const allocations = await Event.find({ venue: venue._id, status: "Active", sessionStart: { $ne: null } });
        const needed = allocations.reduce((max, e) => Math.max(max, e.format === FORMATS.COMPETITION ? e.capacity * 4 : e.capacity), 0);
        if (seats < needed) throw conflict("A capacity reduction would invalidate an existing allocation.");
      }
      const before = venue.toObject();
      venue.name = req.body.name.trim();
      venue.seats = seats;
      await venue.save();
      await audit({ action: "VenueUpdated", actor: req.user, at: now, before, after: venue.toObject() });
    }
    return venue;
  });
  res.json({ venue: result });
});

function validateSession(festival, body) {
  const start = new Date(body.sessionStart);
  const end = new Date(body.sessionEnd);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start >= end) throw badRequest("Session must have positive duration.");
  const pktMinutes = (d) => ((d.getUTCHours() + 5) % 24) * 60 + d.getUTCMinutes();
  const mStart = pktMinutes(start);
  const mEnd = pktMinutes(end);
  if (mStart < 540 || mEnd > 1080 || mStart % 30 || mEnd % 30) throw badRequest("Sessions must start and end on the hour or half hour from 09:00 through 18:00 Pakistan time.");
  const { start: first } = festivalWindow(festival.firstDate);
  const day = body.sessionDay;
  if (![1, 2, 3].includes(Number(day))) throw badRequest("Session day must be 1, 2 or 3.");
  const dayStart = first.getTime() + (Number(day) - 1) * 86400000;
  if (start.getTime() < dayStart + 9 * 3600000 || end.getTime() > dayStart + 18 * 3600000) throw badRequest("Session is outside the selected festival day.");
  return { start, end, day: Number(day) };
}

async function allocationConflict({ event, venue, start, end }) {
  const otherEvents = await Event.find({ _id: { $ne: event._id }, status: "Active", venue: venue._id, sessionStart: { $ne: null } });
  if (otherEvents.some((e) => overlaps(start, end, e.sessionStart, e.sessionEnd))) {
    throw conflict("The venue is already booked for an overlapping session.");
  }

  const ids = (await Entry.find({ event: event._id, status: ENTRY_STATUS.CONFIRMED }).select("roster.user")).flatMap((e) => memberIds(e));
  if (ids.length) {
    const conflicts = await Entry.find({
      event: { $ne: event._id },
      status: ENTRY_STATUS.CONFIRMED,
      "roster.user": { $in: ids },
    }).populate("event");
    const records = conflicts.filter((e) => e.event && e.event.status === "Active" && e.event.sessionStart && overlaps(start, end, e.event.sessionStart, e.event.sessionEnd))
      .map((e) => ({ entryId: e.entryId, eventCode: e.eventCode }));
    if (records.length) throw conflict(`Move conflicts with confirmed commitments: ${JSON.stringify(records)}`);
  }

  if (event.format === FORMATS.COMPETITION && event.judgeAssignments?.length) {
    for (const judgeId of event.judgeAssignments) {
      const assigned = await Event.find({ _id: { $ne: event._id }, status: "Active", judgeAssignments: judgeId, sessionStart: { $ne: null } });
      if (assigned.some((e) => overlaps(start, end, e.sessionStart, e.sessionEnd))) throw conflict("An assigned judge is already booked for an overlapping session.");
    }
  }
}

export const allocateEvent = asyncHandler(async (req, res) => {
  const result = await runExclusive(async ({ festival, now }) => {
    const key = req.headers["x-idempotency-key"] || req.body.idempotencyKey;
    if (key) {
      const replay = await Idempotency.findOne({ key });
      if (replay) {
        if (replay.operation !== "allocate") throw conflict("This transaction ID or idempotency key was reused for a different operation.");
        return replay.response;
      }
    }
    const event = await Event.findOne({ code: req.params.code.toUpperCase() }).populate("organizer");
    if (!event) throw notFound("Event not found.");
    if (req.user.role !== ROLES.ADMIN && String(event.organizer._id) !== String(req.user._id)) throw forbidden("Only the event owner or administrator may allocate this event.");
    if (event.status === "Canceled") throw badRequest("A canceled event cannot be reopened or allocated.");
    const venue = await Venue.findById(req.body.venueId);
    if (!venue) throw notFound("Venue not found.");
    const required = event.format === FORMATS.COMPETITION ? event.capacity * 4 : event.capacity;
    if (venue.seats < required) throw conflict(`Venue has ${venue.seats} seats; this event requires ${required}.`);
    const session = validateSession(festival, req.body);

    if (req.body.expectedVersion != null && Number(req.body.expectedVersion) !== (event.sessionVersion || 0)) {
      throw conflict("The session changed after this page was loaded.");
    }
    await allocationConflict({ event, venue, start: session.start, end: session.end });

    const before = event.toObject();
    event.venue = venue._id;
    event.sessionDay = session.day;
    event.sessionStart = session.start;
    event.sessionEnd = session.end;
    event.sessionVersion = (event.sessionVersion || 0) + 1;
    await event.save();
    await audit({ event: event._id, action: "Allocation", actor: req.user, at: now, before, after: event.toObject(), idempotencyKey: req.body.idempotencyKey });

    const confirmed = await Entry.find({ event: event._id, status: ENTRY_STATUS.CONFIRMED });
    await Promise.all(confirmed.map((entry) => notify(memberIds(entry), {
      action: "Session assigned",
      event,
      entry,
      at: now,
      detail: `${venue.name}, ${session.start.toISOString()} to ${session.end.toISOString()}`,
    })));
    if (key) await Idempotency.create({ key, operation: "allocate", response: event.toObject() });
    return event;
  });
  res.json({ event: result });
});

export const assignJudges = asyncHandler(async (req, res) => {
  const result = await runExclusive(async ({ now }) => {
    const event = await Event.findOne({ code: req.params.code.toUpperCase() });
    if (!event) throw notFound("Event not found.");
    if (req.user.role !== ROLES.ADMIN && String(event.organizer) !== String(req.user._id)) throw forbidden("Only the event owner may assign judges.");
    if (event.format !== FORMATS.COMPETITION) throw badRequest("Only competitions have judge assignments.");
    if (event.judgeAssignmentsFixed) throw conflict("Judge assignments are fixed after the first evaluation.");
    if (!event.venue || !event.sessionStart) throw badRequest("Allocate the competition before assigning judges.");
    const ids = Array.isArray(req.body.judgeIds) ? [...new Set(req.body.judgeIds.map(String))] : [];
    if (ids.length !== 3) throw badRequest("Select exactly three distinct judges.");
    const judges = await User.find({ _id: { $in: ids }, role: ROLES.JUDGE });
    if (judges.length !== 3) throw badRequest("All three assignments must be judge accounts.");
    for (const judge of judges) {
      const clashes = await Event.find({ _id: { $ne: event._id }, status: "Active", judgeAssignments: judge._id, sessionStart: { $ne: null } });
      if (clashes.some((e) => overlaps(event.sessionStart, event.sessionEnd, e.sessionStart, e.sessionEnd))) throw conflict(`Judge ${judge.name} has an overlapping assignment.`);
    }
    const before = event.toObject();
    event.judgeAssignments = ids;
    await event.save();
    await audit({ event: event._id, action: "JudgeAssignment", actor: req.user, at: now, before, after: event.toObject() });
    return event;
  });
  res.json({ event: result });
});

export const submitPayment = asyncHandler(async (req, res) => {
  const result = await runExclusive(async ({ now }) => {
    const key = req.headers["x-idempotency-key"] || req.body.idempotencyKey;
    if (key) {
      const replay = await Idempotency.findOne({ key });
      if (replay) {
        if (replay.operation !== "payment") throw conflict("This transaction ID or idempotency key was reused for a different operation.");
        return replay.response;
      }
    }
    const entry = await Entry.findById(req.params.id);
    if (!entry) throw notFound("Entry not found.");
    if (!entry.roster.some((m) => String(m.user) === String(req.user._id)) && String(entry.captain) !== String(req.user._id)) throw forbidden("Only a roster member or recorded captain may submit payment.");
    if (entry.status === ENTRY_STATUS.WITHDRAWN) throw badRequest("A withdrawn entry cannot accept payments.");
    if (entry.invoiceStatus === "Settled") throw conflict("A settled invoice cannot accept further payments.");
    if (await Payment.exists({ entry: entry._id, status: "Pending" })) throw conflict("Only one payment submission may be pending per entry.");
    const reference = String(req.body.reference || "").trim();
    if (!reference) throw badRequest("Payment reference is required.");
    const normalized = reference.toUpperCase();
    if (await Payment.exists({ referenceNormalized: normalized })) throw conflict("This payment reference is already in use at the festival.");
    const amount = Number(req.body.amount);
    const balance = Math.max(0, entry.balance);
    if (!Number.isInteger(amount) || amount !== balance) throw badRequest(`The simulated payment must equal the outstanding balance of PKR ${balance}.`);
    const payment = await Payment.create({
      entry: entry._id,
      reference,
      referenceNormalized: normalized,
      amount,
      status: "Pending",
      submittedBy: req.user._id,
      submittedAt: now,
    });
    await audit({ event: entry.event, action: "PaymentSubmitted", actor: req.user, at: now, before: null, after: payment.toObject(), idempotencyKey: req.body.idempotencyKey });
    if (key) await Idempotency.create({ key, operation: "payment", response: payment.toObject() });
    return payment;
  });
  res.json({ payment: result });
});

export const reviewPayment = asyncHandler(async (req, res) => {
  const result = await runExclusive(async ({ now }) => {
    const key = req.headers["x-idempotency-key"] || req.body.idempotencyKey;
    if (key) {
      const replay = await Idempotency.findOne({ key });
      if (replay) {
        if (replay.operation !== "payment-review") throw conflict("This transaction ID or idempotency key was reused for a different operation.");
        return replay.response;
      }
    }
    if (req.user.role !== ROLES.ADMIN) throw forbidden("Only the administrator may verify or reject payments.");
    const payment = await Payment.findById(req.params.id);
    if (!payment) throw notFound("Payment not found.");
    if (payment.status !== "Pending") throw conflict("This payment has already been decided.");
    const decision = String(req.body.decision || "").toLowerCase();
    if (!["verify", "reject"].includes(decision)) throw badRequest("Decision must be verify or reject.");
    if (decision === "reject" && !req.body.reason?.trim()) throw badRequest("A rejection reason is required.");
    const entry = await Entry.findById(payment.entry);
    if (!entry) throw notFound("Entry not found.");
    const before = payment.toObject();
    if (decision === "verify") {
      payment.status = "Verified";
      entry.verifiedAmount = (entry.verifiedAmount || 0) + payment.amount;
      entry.balance = Math.max(0, entry.charge - entry.verifiedAmount);
      if (entry.balance === 0) entry.invoiceStatus = "Settled";
    } else {
      payment.status = "Rejected";
      payment.reason = req.body.reason.trim();
    }
    payment.decidedAt = now;
    payment.decidedBy = req.user._id;
    await payment.save();
    await entry.save();
    await audit({ event: entry.event, action: decision === "verify" ? "PaymentVerified" : "PaymentRejected", actor: req.user, at: now, before, after: payment.toObject(), details: decision === "reject" ? payment.reason : null });
    if (key) await Idempotency.create({ key, operation: "payment-review", response: { payment: payment.toObject(), entry: entry.toObject() } });
    return { payment, entry };
  });
  res.json(result);
});

export const settleRefund = asyncHandler(async (req, res) => {
  const result = await runExclusive(async ({ now }) => {
    const key = req.headers["x-idempotency-key"] || req.body.idempotencyKey;
    if (key) {
      const replay = await Idempotency.findOne({ key });
      if (replay) {
        if (replay.operation !== "refund") throw conflict("This transaction ID or idempotency key was reused for a different operation.");
        return replay.response;
      }
    }
    if (req.user.role !== ROLES.ADMIN) throw forbidden("Only the administrator may settle refunds.");
    const entry = await Entry.findById(req.params.id);
    if (!entry) throw notFound("Entry not found.");
    const transactionId = String(req.body.transactionId || "").trim();
    if (!transactionId) throw badRequest("A transaction ID is required.");
    if (await Refund.exists({ transactionId })) throw conflict("Reuse of a transaction ID is rejected.");
    const amount = Number(req.body.amount);
    const due = Math.max(0, (entry.refundEntitlement || 0) - (entry.refundedAmount || 0));
    if (!Number.isInteger(amount) || amount < 1 || amount > due) throw badRequest(`Refund installment must be from 1 to ${due} rupees.`);
    const refund = await Refund.create({ entry: entry._id, transactionId, amount, settledAt: now, settledBy: req.user._id });
    entry.refundedAmount = (entry.refundedAmount || 0) + amount;
    entry.refundStillDue = Math.max(0, (entry.refundEntitlement || 0) - entry.refundedAmount);
    if (entry.refundStillDue === 0) entry.invoiceStatus = "Refunded";
    await entry.save();
    await audit({ event: entry.event, action: "RefundSettled", actor: req.user, at: now, before: null, after: refund.toObject(), idempotencyKey: req.body.idempotencyKey });
    if (key) await Idempotency.create({ key, operation: "refund", response: { refund: refund.toObject(), entry: entry.toObject() } });
    return { refund, entry };
  });
  res.json(result);
});

export const cancelEvent = asyncHandler(async (req, res) => {
  const result = await runExclusive(async ({ festival, now }) => {
    const key = req.headers["x-idempotency-key"] || req.body.idempotencyKey;
    if (key) {
      const replay = await Idempotency.findOne({ key });
      if (replay) {
        if (replay.operation !== "cancel") throw conflict("This transaction ID or idempotency key was reused for a different operation.");
        return replay.response;
      }
    }
    if (req.user.role !== ROLES.ADMIN) throw forbidden("Only the administrator may cancel events.");
    const event = await Event.findOne({ code: req.params.code.toUpperCase() });
    if (!event) throw notFound("Event not found.");
    if (!event.published) throw badRequest("Only published events may be canceled.");
    if (event.attendanceOpen) throw badRequest("Attendance has opened; the event can no longer be canceled.");
    if (event.status === "Canceled") return event;
    const before = event.toObject();
    event.status = "Canceled";
    event.published = false;
    event.venue = null;
    event.sessionStart = null;
    event.sessionEnd = null;
    event.judgeAssignments = [];
    await event.save();

    const entries = await Entry.find({ event: event._id });
    for (const entry of entries) {
      if (entry.status === ENTRY_STATUS.CONFIRMED || entry.status === ENTRY_STATUS.WAITING) {
        entry.status = ENTRY_STATUS.WITHDRAWN;
        entry.endedAt = now;
        entry.withdrawalReason = "Event canceled";
        entry.withdrawnBy = req.user._id;
      }
      await Payment.updateMany(
        { entry: entry._id, status: "Pending" },
        { status: "Rejected", decidedAt: now, decidedBy: req.user._id, reason: "Voided at event cancellation" }
      );
      const verifiedBeforeCancellation = entry.verifiedAmount || 0;
      entry.refundEntitlement = verifiedBeforeCancellation;
      entry.refundStillDue = Math.max(0, entry.refundEntitlement - (entry.refundedAmount || 0));
      entry.balance = 0;
      entry.cancellationId = String(event._id);
      entry.cancellationEntitlementSet = true;
      await entry.save();
      await notify(memberIds(entry), {
        action: "Event canceled",
        event,
        entry,
        at: now,
        detail: `Refund entitlement: PKR ${entry.refundEntitlement}`,
      });
    }
    await audit({ event: event._id, action: "EventCanceled", actor: req.user, at: now, before, after: event.toObject(), idempotencyKey: req.body.idempotencyKey });
    await settleWaitingClaims(now);
    if (key) await Idempotency.create({ key, operation: "cancel", response: event.toObject() });
    return event;
  });
  res.json({ event: result });
});

export const openAttendance = asyncHandler(async (req, res) => {
  const result = await runExclusive(async ({ festival, now }) => {
    if (req.user.role !== ROLES.ADMIN && req.user.role !== ROLES.ORGANIZER) throw forbidden("Only organizers or administrators may open attendance.");
    const event = await Event.findOne({ code: req.params.code.toUpperCase() }).populate("organizer");
    if (!event) throw notFound("Event not found.");
    if (req.user.role === ROLES.ORGANIZER && String(event.organizer._id) !== String(req.user._id)) throw forbidden("Only the event owner may open attendance.");
    if (festival.clock < event.closesAt) throw badRequest("Attendance opens only after registration closes.");
    if (!event.venue || !event.sessionStart) throw badRequest("The event must be scheduled.");
    if (event.status === "Canceled") throw badRequest("Canceled events cannot reopen attendance.");
    if (event.attendanceFinal) throw conflict("Attendance is already final.");
    const entries = await Entry.find({ event: event._id, status: ENTRY_STATUS.CONFIRMED });
    const roster = [...new Set(entries.flatMap(memberIds).map(String))];
    event.attendanceOpen = true;
    event.attendanceFrozen = { venue: event.venue, sessionStart: event.sessionStart, sessionEnd: event.sessionEnd, roster };
    await event.save();
    await audit({ event: event._id, action: "AttendanceOpened", actor: req.user, at: now, before: null, after: event.attendanceFrozen });
    return event;
  });
  res.json({ event: result });
});

export const setAttendance = asyncHandler(async (req, res) => {
  const result = await runExclusive(async ({ now }) => {
    if (req.user.role !== ROLES.ADMIN && req.user.role !== ROLES.ORGANIZER) throw forbidden("Only organizers or administrators may record attendance.");
    const event = await Event.findOne({ code: req.params.code.toUpperCase() });
    if (!event) throw notFound("Event not found.");
    if (req.user.role === ROLES.ORGANIZER && String(event.organizer) !== String(req.user._id)) throw forbidden("Only the event owner may record attendance.");
    if (!event.attendanceOpen) throw badRequest("Attendance is not open.");
    if (event.attendanceFinal) throw conflict("Final attendance cannot be revised.");
    const memberId = req.body.memberId;
    if (!event.attendanceFrozen.roster.map(String).includes(String(memberId))) throw badRequest("This member is not on a confirmed roster.");
    const entry = await Entry.findOne({ event: event._id, status: ENTRY_STATUS.CONFIRMED, "roster.user": memberId });
    if (!entry) throw badRequest("Member has no confirmed entry.");
    if (String(req.body.decision).toLowerCase() === "present" && entry.invoiceStatus !== "Settled") throw badRequest("Only fully settled entries may be marked present.");
    const decision = String(req.body.decision).toLowerCase();
    if (!["present", "absent"].includes(decision)) throw badRequest("Attendance decision must be Present or absent.");
    if (!entry.attendance) entry.attendance = new Map();
    entry.attendance.set(String(memberId), decision === "present" ? "Present" : "Absent");
    await entry.save();
    await audit({ event: event._id, action: "AttendanceRecorded", actor: req.user, at: now, before: null, after: { memberId, decision } });
    return entry;
  });
  res.json({ entry: result });
});

export const finalizeAttendance = asyncHandler(async (req, res) => {
  const result = await runExclusive(async ({ now }) => {
    if (req.user.role !== ROLES.ADMIN && req.user.role !== ROLES.ORGANIZER) throw forbidden("Only organizers or administrators may finalize attendance.");
    const event = await Event.findOne({ code: req.params.code.toUpperCase() });
    if (!event) throw notFound("Event not found.");
    if (req.user.role === ROLES.ORGANIZER && String(event.organizer) !== String(req.user._id)) throw forbidden("Only the event owner may finalize attendance.");
    if (!event.attendanceOpen) throw badRequest("Attendance is not open.");
    if (event.attendanceFinal) return event;
    const entries = await Entry.find({ event: event._id, status: ENTRY_STATUS.CONFIRMED });
    for (const entry of entries) {
      for (const member of entry.roster) {
        if (!entry.attendance?.get(String(member.user))) throw badRequest("Every confirmed member must receive a Present or Absent decision.");
      }
    }
    event.attendanceFinal = true;
    await event.save();
    await audit({ event: event._id, action: "AttendanceFinalized", actor: req.user, at: now, before: false, after: true });
    return event;
  });
  res.json({ event: result });
});

export const saveEvaluation = asyncHandler(async (req, res) => {
  const result = await runExclusive(async ({ now }) => {
    const event = await Event.findOne({ code: req.params.code.toUpperCase() });
    if (!event) throw notFound("Event not found.");
    if (req.user.role !== ROLES.JUDGE) throw forbidden("Only judges may submit evaluations.");
    if (!event.judgeAssignments.map(String).includes(String(req.user._id))) throw forbidden("This competition is not assigned to you.");
    if (event.attendanceFinal !== true) throw badRequest("Judges may evaluate only after attendance is final.");
    if (event.currentPublication > 0) throw conflict("Publication locks ordinary edits.");
    const entry = await Entry.findById(req.params.entryId);
    if (!entry || String(entry.event) !== String(event._id)) throw notFound("Eligible team not found.");

    const presentCount = entry.roster.filter((m) => entry.attendance?.get(String(m.user)) === "Present").length;
    const uniqueCount = new Set(entry.roster.map((m) => String(m.user))).size;
    const captainPresent = entry.attendance?.get(String(entry.captain)) === "Present";
    const required = Math.ceil(uniqueCount * 0.75);
    if (!captainPresent || presentCount < required) throw badRequest("This team is not eligible for evaluation.");

    let evaluation = await Evaluation.findOne({ event: event._id, entry: entry._id, judge: req.user._id });
    if (!evaluation) evaluation = await Evaluation.create({ event: event._id, entry: entry._id, judge: req.user._id });
    const submit = req.body.submit === true;
    const score = {
      Design: Number(req.body.Design),
      Execution: Number(req.body.Execution),
      Impact: Number(req.body.Impact),
    };
    if (submit) {
      if (!["Design", "Execution", "Impact"].every((k) => Number.isInteger(score[k]) && score[k] >= 0 && score[k] <= 100)) {
        throw badRequest("A submission requires whole Design, Execution and Impact scores from 0 through 100.");
      }
      evaluation.submitted = score;
      evaluation.versions.push({ ...score, at: now });
      event.judgeAssignmentsFixed = true;
      await event.save();
      await audit({ event: event._id, action: "EvaluationSubmitted", actor: req.user, at: now, before: null, after: score, details: { entryId: entry._id } });
    } else {
      const draft = evaluation.draft && typeof evaluation.draft === "object" ? { ...evaluation.draft } : {};
      for (const k of ["Design", "Execution", "Impact"]) {
        if (req.body[k] != null) {
          if (!Number.isInteger(Number(req.body[k])) || Number(req.body[k]) < 0 || Number(req.body[k]) > 100) throw badRequest("Draft scores must be whole numbers from 0 through 100.");
          draft[k] = Number(req.body[k]);
        }
      }
      evaluation.draft = draft;
    }
    await evaluation.save();
    return evaluation;
  });
  res.json({ evaluation: result });
});

function teamQualification(entry) {
  const unique = new Map(entry.roster.map((m) => [String(m.user), m]));
  const captainPresent = entry.attendance?.get(String(entry.captain)) === "Present";
  const presentCount = [...unique.values()].filter((m) => entry.attendance?.get(String(m.user)) === "Present").length;
  const required = Math.ceil(unique.size * 0.75);
  if (!captainPresent) return { qualified: false, reason: "The recorded captain is not present." };
  if (presentCount < required) return { qualified: false, reason: `At least ${required} of ${unique.size} roster members must be present.` };
  return { qualified: true, reason: null };
}

export const publishRanking = asyncHandler(async (req, res) => {
  const result = await runExclusive(async ({ now }) => {
    const event = await Event.findOne({ code: req.params.code.toUpperCase() });
    if (!event) throw notFound("Event not found.");
    if (req.user.role !== ROLES.ADMIN && String(event.organizer) !== String(req.user._id)) throw forbidden("Only the event owner may publish results.");
    if (event.format !== FORMATS.COMPETITION) throw badRequest("Only competitions have ranked results.");
    if (!event.attendanceFinal) throw badRequest("Attendance must be final before publication.");

    const entries = await Entry.find({ event: event._id, status: ENTRY_STATUS.CONFIRMED });
    const qualified = entries.filter((e) => teamQualification(e).qualified);
    if (!qualified.length) throw badRequest("At least one team must qualify.");
    for (const entry of qualified) {
      for (const judgeId of event.judgeAssignments) {
        const evaluation = await Evaluation.findOne({ event: event._id, entry: entry._id, judge: judgeId });
        if (!evaluation?.submitted) throw badRequest("Every eligible team needs three submitted evaluations.");
      }
    }

    const rows = [];
    for (const entry of entries) {
      const qualification = teamQualification(entry);
      if (!qualification.qualified) {
        rows.push({ entry: entry._id, teamName: entry.teamName, qualified: false, reason: qualification.reason, rank: null });
        continue;
      }
      let sum = { Design: 0, Execution: 0, Impact: 0 };
      for (const judgeId of event.judgeAssignments) {
        const evaluation = await Evaluation.findOne({ event: event._id, entry: entry._id, judge: judgeId });
        sum.Design += evaluation.submitted.Design;
        sum.Execution += evaluation.submitted.Execution;
        sum.Impact += evaluation.submitted.Impact;
      }
      const averages = {
        Design: sum.Design / 3,
        Execution: sum.Execution / 3,
        Impact: sum.Impact / 3,
      };
      const accepted = await Appeal.find({ event: event._id, entry: entry._id, status: "Accepted" });
      for (const appeal of accepted) averages[appeal.criterion] = Number(appeal.certifiedScore);
      const total = averages.Design * 0.20 + averages.Execution * 0.35 + averages.Impact * 0.45;
      rows.push({
        entry: entry._id,
        teamName: entry.teamName,
        design: averages.Design,
        execution: averages.Execution,
        impact: averages.Impact,
        total,
        qualified: true,
        reason: null,
      });
    }
    // Original entry submission order is Entry.sequence.
    const seqMap = new Map(entries.map((e) => [String(e._id), e.sequence]));
    const ranked = rows.filter((r) => r.qualified).sort((a, b) =>
      b.total - a.total ||
      b.impact - a.impact ||
      seqMap.get(String(a.entry)) - seqMap.get(String(b.entry))
    );
    ranked.sort((a, b) => b.total - a.total || b.impact - a.impact || (seqMap.get(String(a.entry)) - seqMap.get(String(b.entry))));
    ranked.forEach((r, i) => { r.rank = i + 1; });
    const rankMap = new Map(ranked.map((r) => [String(r.entry), r]));
    const finalRows = rows.map((r) => rankMap.get(String(r.entry)) || r);

    const version = (event.currentPublication || 0) + 1;
    const ranking = await Ranking.create({ event: event._id, version, rankings: finalRows, publishedAt: now, publishedBy: req.user._id });
    event.currentPublication = version;
    if (!event.publishedAt) event.publishedAt = now;
    await event.save();
    for (const row of ranked) {
      const entry = entries.find((e) => String(e._id) === String(row.entry));
      if (entry) await notify(memberIds(entry), { action: "Results published", event, entry, at: now, detail: `Publication version ${version}; rank ${row.rank}` });
    }
    await audit({ event: event._id, action: "ResultsPublished", actor: req.user, at: now, before: null, after: ranking.toObject(), details: { version } });
    return ranking;
  });
  res.json({ ranking: result });
});

export const fileAppeal = asyncHandler(async (req, res) => {
  const result = await runExclusive(async ({ now }) => {
    const event = await Event.findOne({ code: req.params.code.toUpperCase() });
    if (!event) throw notFound("Event not found.");
    if (!event.publishedAt || !event.currentPublication) throw badRequest("Results have not been published.");
    const entry = await Entry.findById(req.params.entryId);
    if (!entry || String(entry.event) !== String(event._id)) throw notFound("Team entry not found.");
    if (String(entry.captain) !== String(req.user._id)) throw forbidden("Only the recorded captain may file an appeal.");
    const criterion = req.body.criterion;
    if (!["Design", "Execution", "Impact"].includes(criterion)) throw badRequest("Choose Design, Execution or Impact.");
    if (!req.body.grounds?.trim()) throw badRequest("Written grounds are required.");
    const closesAt = new Date(event.publishedAt).getTime() + 18 * 3600000;
    if (now.getTime() >= closesAt) throw badRequest("The appeal window has closed.");
    if (await Appeal.exists({ event: event._id, entry: entry._id, criterion })) throw conflict("A criterion has already been appealed for this competition.");
    const ranking = await Ranking.findOne({ event: event._id, version: event.currentPublication });
    if (!ranking) throw badRequest("Current publication is missing.");
    const row = ranking.rankings.find((r) => String(r.entry) === String(entry._id));
    if (!row?.qualified || row.rank == null) throw badRequest("Only ranked teams may appeal.");
    const appeal = await Appeal.create({
      event: event._id,
      rankingVersion: event.currentPublication,
      entry: entry._id,
      appellant: req.user._id,
      criterion,
      grounds: req.body.grounds.trim(),
      filedAt: now,
    });
    await audit({ event: event._id, action: "AppealFiled", actor: req.user, at: now, before: null, after: appeal.toObject() });
    return appeal;
  });
  res.json({ appeal: result });
});

export const ruleAppeal = asyncHandler(async (req, res) => {
  const result = await runExclusive(async ({ now }) => {
    if (req.user.role !== ROLES.ADMIN) throw forbidden("Only the administrator may rule on appeals.");
    const appeal = await Appeal.findById(req.params.id);
    if (!appeal) throw notFound("Appeal not found.");
    if (appeal.status !== "Pending") throw conflict("This appeal has already been ruled.");
    const event = await Event.findById(appeal.event);
    if (!event) throw notFound("Event not found.");
    if (appeal.rankingVersion !== event.currentPublication) {
      throw conflict("This appeal is based on a superseded ranking and requires a fresh review of the current publication.");
    }
    if (!req.body.reason?.trim()) throw badRequest("A ruling reason is required.");
    const decision = String(req.body.decision || "").toLowerCase();
    if (!["accept", "reject"].includes(decision)) throw badRequest("Decision must be accept or reject.");
    if (decision === "accept") {
      const score = Number(req.body.certifiedScore);
      if (!Number.isInteger(score) || score < 0 || score > 100) throw badRequest("Certified score must be a whole number from 0 through 100.");
      const ranking = await Ranking.findOne({ event: event._id, version: event.currentPublication });
      const row = ranking?.rankings.find((r) => String(r.entry) === String(appeal.entry));
      const displayed = row?.[appeal.criterion.toLowerCase()];
      if (Number(displayed) === score) throw badRequest("The certified score must differ from the disputed average.");
      appeal.status = "Accepted";
      appeal.certifiedScore = score;
      appeal.decidedAt = now;
      appeal.decidedBy = req.user._id;
      appeal.reason = req.body.reason.trim();
      await appeal.save();

      // Re-publish a complete immutable ranking, replacing this criterion average.
      const entries = await Entry.find({ event: event._id, status: ENTRY_STATUS.CONFIRMED });
      const rows = [];
      for (const entry of entries) {
        const qualification = teamQualification(entry);
        if (!qualification.qualified) {
          rows.push({ entry: entry._id, teamName: entry.teamName, qualified: false, reason: qualification.reason, rank: null });
          continue;
        }
        const averages = { Design: 0, Execution: 0, Impact: 0 };
        for (const judgeId of event.judgeAssignments) {
          const evaluation = await Evaluation.findOne({ event: event._id, entry: entry._id, judge: judgeId });
          for (const criterion of ["Design", "Execution", "Impact"]) averages[criterion] += evaluation.submitted[criterion];
        }
        for (const criterion of ["Design", "Execution", "Impact"]) averages[criterion] /= 3;
        const accepted = await Appeal.find({ event: event._id, entry: entry._id, status: "Accepted" });
        for (const acceptedAppeal of accepted) averages[acceptedAppeal.criterion] = Number(acceptedAppeal.certifiedScore);
        rows.push({
          entry: entry._id,
          teamName: entry.teamName,
          design: averages.Design,
          execution: averages.Execution,
          impact: averages.Impact,
          total: averages.Design * 0.20 + averages.Execution * 0.35 + averages.Impact * 0.45,
          qualified: true,
          reason: null,
        });
      }
      const seqMap = new Map(entries.map((e) => [String(e._id), e.sequence]));
      const ranked = rows.filter((r) => r.qualified).sort((a, b) => b.total - a.total || b.impact - a.impact || seqMap.get(String(a.entry)) - seqMap.get(String(b.entry)));
      ranked.forEach((r, i) => { r.rank = i + 1; });
      const rankMap = new Map(ranked.map((r) => [String(r.entry), r]));
      const finalRows = rows.map((r) => rankMap.get(String(r.entry)) || r);
      const version = event.currentPublication + 1;
      const newRanking = await Ranking.create({ event: event._id, version, rankings: finalRows, publishedAt: now, publishedBy: req.user._id });
      appeal.resultingVersion = version;
      await appeal.save();
      event.currentPublication = version;
      await event.save();

      const beforeRows = new Map(ranking.rankings.map((r) => [String(r.entry), r]));
      for (const row of finalRows) {
        const entry = entries.find((e) => String(e._id) === String(row.entry));
        if (!entry) continue;
        const before = beforeRows.get(String(row.entry));
        const changed = !before ||
          before.rank !== row.rank ||
          before.design !== row.design ||
          before.execution !== row.execution ||
          before.impact !== row.impact ||
          before.total !== row.total;
        if (changed) {
          await notify(memberIds(entry), { action: "Ranking changed", event, entry, at: now, detail: `Publication version ${version}; rank ${row.rank}` });
        }
      }
      await notify([appeal.appellant], { action: "Appeal accepted", event, entry: await Entry.findById(appeal.entry), at: now, detail: `Certified ${appeal.criterion} score: ${score}` });
      await audit({ event: event._id, action: "AppealAccepted", actor: req.user, at: now, before: ranking.toObject(), after: newRanking.toObject(), details: { appealId: appeal._id, certifiedScore: score } });
    } else {
      appeal.status = "Rejected";
      appeal.decidedAt = now;
      appeal.decidedBy = req.user._id;
      appeal.reason = req.body.reason.trim();
      await appeal.save();
      await audit({ event: event._id, action: "AppealRejected", actor: req.user, at: now, before: null, after: appeal.toObject(), details: appeal.reason });
      const entry = await Entry.findById(appeal.entry);
      await notify(memberIds(entry), { action: "Appeal rejected", event, entry, at: now, detail: appeal.reason });
    }
    return appeal;
  });
  res.json({ appeal: result });
});

export const getRanking = asyncHandler(async (req, res) => {
  const event = await Event.findOne({ code: req.params.code.toUpperCase() });
  if (!event) throw notFound("Event not found.");
  const version = req.query.version ? Number(req.query.version) : event.currentPublication;
  if (!version) return res.json({ ranking: null });
  const ranking = await Ranking.findOne({ event: event._id, version });
  if (!ranking) throw notFound("Ranking version not found.");
  const view = ranking.toObject();
  view.rankings = view.rankings.map((row) => {
    const rounded = (value) => value == null ? null : (Math.floor(Number(value) * 100 + 0.5) / 100).toFixed(2);
    return {
      ...row,
      designDisplay: rounded(row.design),
      executionDisplay: rounded(row.execution),
      impactDisplay: rounded(row.impact),
      totalDisplay: rounded(row.total),
    };
  });
  res.json({ ranking: view });
});

export const judgeAssignments = asyncHandler(async (req, res) => {
  if (req.user.role !== ROLES.JUDGE) throw forbidden("Judge access required.");
  const events = await Event.find({ judgeAssignments: req.user._id, status: "Active" }).populate("organizer", "name").sort({ sessionStart: 1 });
  const assignments = [];
  for (const event of events) {
    const entries = await Entry.find({ event: event._id, status: ENTRY_STATUS.CONFIRMED }).sort({ sequence: 1 });
    const teams = [];
    for (const entry of entries) {
      const qualification = teamQualification(entry);
      if (!qualification.qualified) continue;
      const evaluation = await Evaluation.findOne({ event: event._id, entry: entry._id, judge: req.user._id });
      teams.push({
        id: String(entry._id),
        entryId: entry.entryId,
        teamName: entry.teamName,
        draft: evaluation?.draft || null,
        submitted: evaluation?.submitted || null,
        versions: evaluation?.versions || [],
      });
    }
    assignments.push({ event, teams, attendanceFinal: event.attendanceFinal });
  }
  res.json({ assignments });
});

export const entryHistory = asyncHandler(async (req, res) => {
  if (req.user.role !== ROLES.ADMIN) throw forbidden("Administrator access required.");
  let entry = null;
  if (req.params.entryId) entry = await Entry.findById(req.params.entryId);
  else if (req.params.reference) {
    const payment = await Payment.findOne({ referenceNormalized: String(req.params.reference).trim().toUpperCase() });
    if (payment) entry = await Entry.findById(payment.entry);
  }
  if (!entry) throw notFound("Entry or payment reference not found.");
  const payments = await Payment.find({ entry: entry._id }).sort({ submittedAt: 1 });
  const refunds = await Refund.find({ entry: entry._id }).sort({ settledAt: 1 });
  res.json({ entry, payments, refunds });
});

export const financialReport = asyncHandler(async (req, res) => {
  if (req.user.role !== ROLES.ADMIN) throw forbidden("Administrator access required.");
  const filter = {};
  if (req.query.organizer) filter.organizer = req.query.organizer;
  if (req.query.eventCode) filter.code = String(req.query.eventCode).toUpperCase();
  const events = await Event.find(filter).select("_id code title organizer");
  const eventIds = events.map((e) => e._id);
  const entries = await Entry.find({ event: { $in: eventIds } });
  const payments = await Payment.find({ entry: { $in: entries.map((e) => e._id) }, status: "Verified" });
  const refunds = await Refund.find({ entry: { $in: entries.map((e) => e._id) } });
  const counts = {};
  for (const entry of entries) counts[entry.status] = (counts[entry.status] || 0) + 1;
  res.json({
    entryCountsByStatus: counts,
    verifiedReceipts: payments.reduce((sum, p) => sum + p.amount, 0),
    refundsPaid: refunds.reduce((sum, r) => sum + r.amount, 0),
    refundsOutstanding: entries.reduce((sum, e) => sum + (e.refundStillDue || 0), 0),
    netCashRetained: payments.reduce((sum, p) => sum + p.amount, 0) - refunds.reduce((sum, r) => sum + r.amount, 0),
  });
});

export const auditTrace = asyncHandler(async (req, res) => {
  if (req.user.role !== ROLES.ADMIN) throw forbidden("Administrator access required.");
  const event = req.params.code ? await Event.findOne({ code: req.params.code.toUpperCase() }) : null;
  const filter = event ? { event: event._id } : {};
  if (req.query.action) filter.action = req.query.action;
  const rows = await Audit.find(filter).sort({ at: 1 });
  res.json({ trace: rows });
});
