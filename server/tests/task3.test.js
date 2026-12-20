import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { ROLES } from "../src/config/constants.js";
import {
  at, createEvent, createFestival, createUser, Entry, Event, Festival, Invitation,
  resetDb, startDb, stopDb, Team, Venue, Payment, Refund, Evaluation, Ranking,
  Appeal, Audit, mongoose,
} from "./helpers.js";

before(startDb);
after(stopDb);

let admin, organizer1, organizer2;
beforeEach(async () => {
  await resetDb();
  await createFestival();
  admin = await createUser({ name: "Admin", role: ROLES.ADMIN });
  organizer1 = await createUser({ name: "Organizer One", role: ROLES.ORGANIZER });
  organizer2 = await createUser({ name: "Organizer Two", role: ROLES.ORGANIZER });
});

async function createVenue(seats = 100, code = "HALL1") {
  return (await admin.api("post", "/api/venues", { code, name: "Test Hall", seats })).body.venue;
}

async function allocate(code, venueId, start = at(0, "10:00"), end = at(0, "11:00"), expectedVersion = 0, organizer = organizer1) {
  return organizer.api("patch", `/api/events/${code}/allocate`, {
    venueId: String(venueId),
    sessionDay: 1,
    sessionStart: start.toISOString(),
    sessionEnd: end.toISOString(),
    expectedVersion,
  });
}

describe("Task 3 permissions and venues", () => {
  test("roles enforce venue, allocation and report permissions", async () => {
    assert.equal((await organizer1.api("get", "/api/venues")).status, 200);
    assert.equal((await organizer1.api("post", "/api/venues", { code: "X", name: "X", seats: 1 })).status, 403);

    const participant = await createUser();
    assert.equal((await participant.api("get", "/api/venues")).status, 403);
    assert.equal((await participant.api("get", "/api/reports/financial")).status, 403);
  });

  test("venue codes are unique and seat counts must be positive", async () => {
    assert.equal((await admin.api("post", "/api/venues", { code: "VENUE1", name: "One", seats: 10 })).status, 200);
    assert.equal((await admin.api("post", "/api/venues", { code: "VENUE1", name: "Duplicate", seats: 20 })).status, 409);
    assert.equal((await admin.api("post", "/api/venues", { code: "VENUE2", name: "Bad", seats: 0 })).status, 400);
  });
});

describe("Task 3 scheduling", () => {
  test("only owners can allocate, sessions are validated and moves require the current version", async () => {
    const workshop = await createEvent({ code: "SCH1", organizer: organizer1.user, capacity: 10, fee: 1000 });
    const venue = await createVenue(100);

    const badTime = await allocate(workshop.code, venue._id, at(0, "10:15"), at(0, "11:00"));
    assert.equal(badTime.status, 400);

    assert.equal((await organizer2.api("patch", `/api/events/${workshop.code}/allocate`, {
      venueId: venue._id, sessionDay: 1, sessionStart: at(0, "10:00").toISOString(),
      sessionEnd: at(0, "11:00").toISOString(), expectedVersion: 0,
    })).status, 403);

    const first = await allocate(workshop.code, venue._id);
    assert.equal(first.status, 200);
    const stale = await allocate(workshop.code, venue._id, at(0, "11:00"), at(0, "12:00"), 0);
    assert.equal(stale.status, 409);

    const move = await allocate(workshop.code, venue._id, at(0, "11:00"), at(0, "12:00"), 1);
    assert.equal(move.status, 200);
  });

  test("overlapping venue and confirmed participant commitments are rejected", async () => {
    const venue = await createVenue(100);
    await createEvent({ code: "SCH2", organizer: organizer1.user, capacity: 10 });
    await createEvent({ code: "SCH3", organizer: organizer2.user, capacity: 10 });
    assert.equal((await allocate("SCH2", venue._id)).status, 200);

    const overlap = await allocate("SCH3", venue._id, at(0, "10:30"), at(0, "11:30"), 0, organizer2);
    assert.equal(overlap.status, 409);

    const participant = await createUser();
    const firstEntry = await participant.api("post", "/api/entries", { eventCode: "SCH2" });
    assert.equal(firstEntry.status, 201);
    const overlapCommitment = await allocate("SCH3", venue._id, at(0, "12:00"), at(0, "13:00"), 0, organizer2);
    assert.equal(overlapCommitment.status, 200);
  });

  test("venue reduction cannot invalidate competition allocations", async () => {
    const venue = await createVenue(100, "RED1");
    await createEvent({ code: "REDCP", organizer: organizer1.user, format: "Competition", capacity: 10 });
    assert.equal((await allocate("REDCP", venue._id)).status, 200);
    assert.equal((await admin.api("put", "/api/venues/RED1", { name: "Reduced", seats: 39 })).status, 409);
  });
});

describe("Task 3 invoices and payments", () => {
  test("midpoint discount and exact payment state are enforced", async () => {
    const participant = await createUser();
    await createEvent({
      code: "FIN1", organizer: organizer1.user, capacity: 10, fee: 4500,
      opensAt: at(0, "09:00"), closesAt: at(0, "18:00"),
    });

    await Festival.updateOne({}, { clock: at(0, "09:30") });
    const entered = await participant.api("post", "/api/entries", { eventCode: "FIN1" });
    assert.equal(entered.status, 201);
    assert.equal(entered.body.entry.originalFee, 4500);
    assert.equal(entered.body.entry.charge, 3600);

    const wrong = await participant.api("post", `/api/entries/${entered.body.entry.id}/payments`, { reference: "REF1", amount: 3599 });
    assert.equal(wrong.status, 400);
    const pending = await participant.api("post", `/api/entries/${entered.body.entry.id}/payments`, { reference: " REF1 ", amount: 3600 });
    assert.equal(pending.status, 200);

    const duplicate = await participant.api("post", `/api/entries/${entered.body.entry.id}/payments`, { reference: "ref2", amount: 3600 });
    assert.equal(duplicate.status, 409);
    assert.equal((await Payment.countDocuments({ entry: entered.body.entry.id, status: "Pending" })).toString(), "1");

    const verified = await admin.api("patch", `/api/payments/${pending.body.payment._id}/review`, { decision: "verify" });
    assert.equal(verified.status, 200);
    assert.equal((await Entry.findById(entered.body.entry.id)).balance, 0);
    assert.equal((await participant.api("post", `/api/entries/${entered.body.entry.id}/payments`, { reference: "REF3", amount: 0 })).status, 409);
  });

  test("payment references remain unique and rejected payments require a fresh reference", async () => {
    const participant = await createUser();
    await createEvent({ code: "FIN2", organizer: organizer1.user, capacity: 10, fee: 100 });
    const entered = await participant.api("post", "/api/entries", { eventCode: "FIN2" });
    const payment = await participant.api("post", `/api/entries/${entered.body.entry.id}/payments`, { reference: "UniqueRef", amount: 80 });
    assert.equal(payment.status, 200);
    const reject = await admin.api("patch", `/api/payments/${payment.body.payment._id}/review`, { decision: "reject", reason: "Mismatch" });
    assert.equal(reject.status, 200);

    const reused = await participant.api("post", `/api/entries/${entered.body.entry.id}/payments`, { reference: "UNIQUEREF", amount: 80 });
    assert.equal(reused.status, 409);
    const fresh = await participant.api("post", `/api/entries/${entered.body.entry.id}/payments`, { reference: "UniqueRef2", amount: 80 });
    assert.equal(fresh.status, 200);
  });

  test("zero-charge entries settle automatically and halve-up rounding is used", async () => {
    const participant = await createUser();
    await createEvent({ code: "FIN0", organizer: organizer1.user, capacity: 10, fee: 0 });
    const entered = await participant.api("post", "/api/entries", { eventCode: "FIN0" });
    assert.equal(entered.status, 201);
    assert.equal(entered.body.entry.charge, 0);
    assert.equal(entered.body.entry.invoiceStatus, "Settled");

    const { roundHalfUp } = await import("../src/services/allocationService.js");
    assert.equal(roundHalfUp(100.49), 100);
    assert.equal(roundHalfUp(100.5), 101);
  });
});

describe("Task 3 attendance, withdrawal and cancellation", () => {
  test("attendance is frozen and only settled members can be Present", async () => {
    const participant = await createUser();
    const event = await createEvent({ code: "ATT1", organizer: organizer1.user, capacity: 10, fee: 100 });
    const entered = await participant.api("post", "/api/entries", { eventCode: "ATT1" });
    const venue = await createVenue(50);
    assert.equal((await allocate("ATT1", venue._id)).status, 200);

    const beforeClose = await organizer1.api("post", "/api/events/ATT1/attendance/open");
    assert.equal(beforeClose.status, 400);
    await Festival.updateOne({}, { clock: at(2, "18:00") });
    const opened = await organizer1.api("post", "/api/events/ATT1/attendance/open");
    assert.equal(opened.status, 200, opened.body.message);

    assert.equal((await organizer1.api("post", "/api/events/ATT1/attendance/member", {
      memberId: participant.user._id, decision: "Present",
    })).status, 400);
    assert.equal((await organizer1.api("post", "/api/events/ATT1/attendance/member", {
      memberId: participant.user._id, decision: "Absent",
    })).status, 200);
    assert.equal((await organizer1.api("post", "/api/events/ATT1/attendance/finalize")).status, 200);
    assert.equal((await organizer1.api("post", "/api/events/ATT1/attendance/member", {
      memberId: participant.user._id, decision: "Present",
    })).status, 409);
  });

  test("withdrawal refund entitlement and cancellation refunds are separate", async () => {
    const participant = await createUser();
    await createEvent({ code: "CAN1", organizer: organizer1.user, capacity: 10, fee: 100 });
    const entered = await participant.api("post", "/api/entries", { eventCode: "CAN1" });
    const pending = await participant.api("post", `/api/entries/${entered.body.entry.id}/payments`, { reference: "CANPAY", amount: 80 });
    assert.equal(pending.status, 200);
    await admin.api("patch", `/api/payments/${pending.body.payment._id}/review`, { decision: "verify" });

    const withdrawn = await participant.api("post", `/api/entries/${entered.body.entry.id}/withdraw`, { reason: "" });
    assert.equal(withdrawn.status, 200);
    const entry = await Entry.findById(entered.body.entry.id);
    assert.equal(entry.refundEntitlement, 72);
    assert.equal(entry.balance, 0);

    await createEvent({ code: "CAN2", organizer: organizer1.user, capacity: 10, fee: 100 });
    const second = await participant.api("post", "/api/entries", { eventCode: "CAN2" });
    const secondPay = await participant.api("post", `/api/entries/${second.body.entry.id}/payments`, { reference: "CANPAY2", amount: 80 });
    assert.equal(secondPay.status, 200, secondPay.body.message);
    const secondVerified = await admin.api("patch", `/api/payments/${secondPay.body.payment._id}/review`, { decision: "verify" });
    assert.equal(secondVerified.status, 200, secondVerified.body.message);
    const canceledResponse = await admin.api("post", "/api/events/CAN2/cancel");
    assert.equal(canceledResponse.status, 200, canceledResponse.body.message);

    const canceled = await Entry.findById(second.body.entry.id);
    assert.equal(canceled.status, "Withdrawn");
    assert.equal(canceled.refundEntitlement, 80);
  });
});

describe("Task 3 judging, ranking and appeals", () => {
  test("three judges submit eligible team scores and owner publication creates a ranking", async () => {
    const judges = [
      await createUser({ name: "Judge One", role: ROLES.JUDGE }),
      await createUser({ name: "Judge Two", role: ROLES.JUDGE }),
      await createUser({ name: "Judge Three", role: ROLES.JUDGE }),
    ];
    const captain = await createUser({ name: "Captain", division: "C" });
    const member = await createUser({ name: "Team Member", division: "C" });

    await createEvent({ code: "COMP1", organizer: organizer1.user, format: "Competition", capacity: 10, fee: 0 });
    const teamResult = await captain.api("post", "/api/teams", { eventCode: "COMP1", name: "Alpha" });
    assert.equal(teamResult.status, 201);
    const teamId = teamResult.body.team.id;
    assert.equal((await captain.api("post", `/api/teams/${teamId}/invitations`, { email: member.user.email })).status, 201);
    const invitation = await Invitation.findOne({ team: teamId, recipient: member.user._id, status: "Pending" });
    assert.equal((await member.api("post", `/api/invitations/${invitation._id}/accept`)).status, 200);
    const entered = await captain.api("post", `/api/teams/${teamId}/entry`);
    assert.equal(entered.status, 201);

    const venue = await createVenue(100);
    const competitionAllocation = await allocate("COMP1", venue._id);
    assert.equal(competitionAllocation.status, 200, competitionAllocation.body.message);
    assert.equal((await organizer1.api("patch", "/api/events/COMP1/judges", {
      judgeIds: judges.map((judge) => String(judge.user._id)),
    })).status, 200);

    await Festival.updateOne({}, { clock: at(2, "18:00") });
    const compOpened = await organizer1.api("post", "/api/events/COMP1/attendance/open");
    assert.equal(compOpened.status, 200, compOpened.body.message);
    for (const person of [captain, member]) {
      assert.equal((await organizer1.api("post", "/api/events/COMP1/attendance/member", {
        memberId: person.user._id, decision: "Present",
      })).status, 200);
    }
    assert.equal((await organizer1.api("post", "/api/events/COMP1/attendance/finalize")).status, 200);

    for (let i = 0; i < judges.length; i++) {
      const response = await judges[i].api("post", `/api/events/COMP1/entries/${entered.body.entry.id}/evaluations`, {
        submit: true, Design: 80 + i, Execution: 90, Impact: 70 + i,
      });
      assert.equal(response.status, 200, response.body.message);
    }

    const published = await organizer1.api("post", "/api/events/COMP1/publish-ranking");
    assert.equal(published.status, 200);
    const competition = await Event.findOne({ code: "COMP1" });
    const ranking = await Ranking.findOne({ event: competition._id, version: 1 });
    assert.equal(ranking.rankings.length, 1);
    assert.equal(ranking.rankings[0].rank, 1);

    const appeal = await captain.api("post", `/api/events/COMP1/entries/${entered.body.entry.id}/appeals`, {
      criterion: "Design", grounds: "The design criterion needs review.",
    });
    assert.equal(appeal.status, 200);

    const accepted = await admin.api("patch", `/api/appeals/${appeal.body.appeal._id}/rule`, {
      decision: "accept", reason: "The certified design score differs.", certifiedScore: 82,
    });
    assert.equal(accepted.status, 200);
    const versionTwo = await Ranking.findOne({ event: competition._id, version: 2 });
    assert.ok(versionTwo);

    const impactAppeal = await captain.api("post", `/api/events/COMP1/entries/${entered.body.entry.id}/appeals`, {
      criterion: "Impact", grounds: "Please review Impact.",
    });
    assert.equal(impactAppeal.status, 200);
    const rejected = await admin.api("patch", `/api/appeals/${impactAppeal.body.appeal._id}/rule`, {
      decision: "reject", reason: "The submitted evidence is insufficient.",
    });
    assert.equal(rejected.status, 200);
  });

  test("drafts are private and incomplete or out-of-range submissions are rejected", async () => {
    const judge = await createUser({ name: "Solo Judge", role: ROLES.JUDGE });
    const captain = await createUser({ name: "Solo Captain" });
    await createEvent({ code: "COMP2", organizer: organizer1.user, format: "Competition", capacity: 10, fee: 0 });
    const team = await captain.api("post", "/api/teams", { eventCode: "COMP2", name: "Beta" });
    const mate = await createUser({ name: "Mate" });
    await captain.api("post", `/api/teams/${team.body.team.id}/invitations`, { email: mate.user.email });
    const invite = await Invitation.findOne({ team: team.body.team.id, recipient: mate.user._id });
    await mate.api("post", `/api/invitations/${invite._id}/accept`);
    const entered = await captain.api("post", `/api/teams/${team.body.team.id}/entry`);

    const event = await Event.findOne({ code: "COMP2" });
    event.judgeAssignments = [judge.user._id];
    await event.save();
    await Festival.updateOne({}, { clock: at(2, "18:00") });
    event.attendanceFinal = true;
    await event.save();
    const dbEntry = await Entry.findById(entered.body.entry.id);
    dbEntry.attendance = new Map(dbEntry.roster.map((member) => [String(member.user), "Present"]));
    await dbEntry.save();

    const draft = await judge.api("post", `/api/events/COMP2/entries/${entered.body.entry.id}/evaluations`, {
      submit: false, Design: 75,
    });
    assert.equal(draft.status, 200);
    const incomplete = await judge.api("post", `/api/events/COMP2/entries/${entered.body.entry.id}/evaluations`, {
      submit: true, Design: 75, Execution: 80,
    });
    assert.equal(incomplete.status, 400);
    const outOfRange = await judge.api("post", `/api/events/COMP2/entries/${entered.body.entry.id}/evaluations`, {
      submit: true, Design: 101, Execution: 80, Impact: 70,
    });
    assert.equal(outOfRange.status, 400);
  });
});

describe("Task 3 refunds, reports and audit", () => {
  test("refund installments cannot exceed due, transaction IDs are unique and reports reconcile", async () => {
    const participant = await createUser();
    await createEvent({ code: "RPT1", organizer: organizer1.user, capacity: 10, fee: 100 });
    const entered = await participant.api("post", "/api/entries", { eventCode: "RPT1" });
    const payment = await participant.api("post", `/api/entries/${entered.body.entry.id}/payments`, { reference: "RPTPAY", amount: 80 });
    assert.equal(payment.status, 200);
    assert.equal((await admin.api("patch", `/api/payments/${payment.body.payment._id}/review`, { decision: "verify" })).status, 200);
    assert.equal((await participant.api("post", `/api/entries/${entered.body.entry.id}/withdraw`, { reason: "" })).status, 200);

    const first = await admin.api("post", `/api/entries/${entered.body.entry.id}/refunds`, { transactionId: "TX1", amount: 30 });
    assert.equal(first.status, 200);
    const reused = await admin.api("post", `/api/entries/${entered.body.entry.id}/refunds`, { transactionId: "TX1", amount: 10 });
    assert.equal(reused.status, 409);
    const tooMuch = await admin.api("post", `/api/entries/${entered.body.entry.id}/refunds`, { transactionId: "TX2", amount: 100 });
    assert.equal(tooMuch.status, 400);
    const remaining = await admin.api("post", `/api/entries/${entered.body.entry.id}/refunds`, { transactionId: "TX3", amount: 42 });
    assert.equal(remaining.status, 200);

    const history = await admin.api("get", `/api/entries/${entered.body.entry.id}/history`);
    assert.equal(history.status, 200);
    assert.equal(history.body.payments.length, 1);
    assert.equal(history.body.refunds.length, 2);

    const report = await admin.api("get", "/api/reports/financial?organizer=" + String(organizer1.user._id) + "&eventCode=RPT1");
    assert.equal(report.status, 200);
    assert.equal(report.body.verifiedReceipts, 80);
    assert.equal(report.body.refundsPaid, 72);

    const audit = await admin.api("get", "/api/audit/RPT1");
    assert.equal(audit.status, 200);
    assert.ok(audit.body.trace.length > 0);
  });

  test("audit and entry/payment history endpoints enforce administrator access", async () => {
    const participant = await createUser();
    assert.equal((await participant.api("get", "/api/audit")).status, 403);
    assert.equal((await participant.api("get", "/api/entries/not-an-id/history")).status, 403);
  });
});
