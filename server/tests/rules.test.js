import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { ROLES } from "../src/config/constants.js";
import { notify } from "../src/services/notificationService.js";
import { runExclusive } from "../src/utils/transaction.js";
import {
  at, createEvent, createFestival, createUser, Entry, Invitation, Notification, resetDb, startDb, stopDb, Team, Venue, Payment,
} from "./helpers.js";

before(startDb);
after(stopDb);

let organizer;
beforeEach(async () => {
  await resetDb();
  await createFestival();
  organizer = await createUser({ name: "Org", role: ROLES.ORGANIZER });
});

const enterWorkshop = (person, code) => person.api("post", "/api/entries", { eventCode: code });
const statusOf = async (person, code) => (await Entry.findOne({ eventCode: code, "roster.user": person.user._id }).sort({ sequence: -1 }))?.status;

/** Gives `person` n confirmed entries in fresh, roomy workshops. */
async function fillAllowance(person, n = 4) {
  for (let i = 0; i < n; i += 1) {
    const code = `FILL${person.user.name}${i}`.toUpperCase().replace(/[^A-Z0-9]/g, "");
    await createEvent({ code, organizer: organizer.user, capacity: 10 });
    assert.equal((await enterWorkshop(person, code)).status, 201);
  }
}

async function formTeam(captain, code, name, members = []) {
  const res = await captain.api("post", "/api/teams", { eventCode: code, name });
  assert.equal(res.status, 201, res.body.message);
  const teamId = res.body.team.id;
  for (const member of members) {
    assert.equal((await captain.api("post", `/api/teams/${teamId}/invitations`, { email: member.user.email })).status, 201);
    const invitation = await Invitation.findOne({ team: teamId, recipient: member.user._id, status: "Pending" });
    assert.equal((await member.api("post", `/api/invitations/${invitation._id}/accept`)).status, 200);
  }
  return teamId;
}

describe("workshop entries", () => {
  test("first request is confirmed, next joins the waiting list, duplicates are rejected", async () => {
    await createEvent({ code: "WS1", organizer: organizer.user, capacity: 1 });
    const a = await createUser();
    const b = await createUser();

    assert.equal((await enterWorkshop(a, "WS1")).body.entry.status, "Confirmed");
    assert.equal((await enterWorkshop(b, "WS1")).body.entry.status, "Waiting");
    assert.equal((await enterWorkshop(a, "WS1")).status, 409);
    assert.equal(await Entry.countDocuments({ eventCode: "WS1" }), 2);

    const view = (await b.api("get", "/api/events/WS1")).body.event;
    assert.deepEqual([view.vacancies, view.queueSize, view.myStatus], [0, 1, "Waiting"]);
  });

  test("a free place is declined at the allowance, but waiting is still allowed", async () => {
    const p = await createUser({ name: "Limit" });
    await fillAllowance(p);
    await createEvent({ code: "FREE", organizer: organizer.user, capacity: 5 });
    await createEvent({ code: "FULL", organizer: organizer.user, capacity: 1 });
    await enterWorkshop(await createUser(), "FULL");

    const noticesBefore = await Notification.countDocuments();
    const declined = await enterWorkshop(p, "FREE");
    assert.equal(declined.status, 409);
    assert.equal(await Entry.countDocuments({ eventCode: "FREE" }), 0);
    assert.equal(await Notification.countDocuments(), noticesBefore, "rejected actions generate no notices");

    assert.equal((await enterWorkshop(p, "FULL")).body.entry.status, "Waiting");
    const mine = (await p.api("get", "/api/entries/mine")).body;
    assert.deepEqual(mine.allowance, { limit: 4, confirmed: 4, remaining: 0 });
  });
});

describe("teams and invitations", () => {
  test("captain-only actions, invite expiry on join and on lock, roster locking", async () => {
    await createEvent({ code: "CP1", organizer: organizer.user, format: "Competition", capacity: 3 });
    const cap = await createUser({ name: "Cap" });
    const mate = await createUser({ name: "Mate" });
    const other = await createUser({ name: "Other" });
    const late = await createUser({ name: "Late" });

    // A second team invites Mate; joining Cap's team must expire that invitation.
    const otherTeam = await formTeam(other, "CP1", "Others");
    await other.api("post", `/api/teams/${otherTeam}/invitations`, { email: mate.user.email });
    const teamId = await formTeam(cap, "CP1", "Caps", [mate]);
    assert.equal((await Invitation.findOne({ team: otherTeam, recipient: mate.user._id })).status, "Expired");

    assert.equal((await mate.api("post", `/api/teams/${teamId}/invitations`, { email: late.user.email })).status, 403);
    assert.equal((await cap.api("post", `/api/teams/${teamId}/invitations`, { email: late.user.email })).status, 201);
    assert.equal((await cap.api("post", `/api/teams/${teamId}/invitations`, { email: late.user.email })).status, 409, "no second outstanding invite");
    assert.equal((await mate.api("post", `/api/teams/${teamId}/entry`)).status, 403, "only the captain enters");

    const entered = await cap.api("post", `/api/teams/${teamId}/entry`);
    assert.equal(entered.body.entry.status, "Confirmed");
    assert.equal(entered.body.entry.roster.length, 2);
    assert.equal((await Team.findById(teamId)).locked, true);
    assert.equal((await Invitation.findOne({ team: teamId, recipient: late.user._id })).status, "Expired", "lock expires outstanding invites");
    assert.equal((await mate.api("post", `/api/teams/${teamId}/leave`)).status, 409, "roster locked");
    assert.equal((await cap.api("post", `/api/teams/${teamId}/entry`)).status, 409, "no duplicate entry");

    const captainNotices = await Notification.find({ recipient: cap.user._id }).distinct("action");
    assert.ok(captainNotices.includes("Invitation accepted"));
  });

  test("a team needs 2–4 members and a captain must transfer before leaving", async () => {
    await createEvent({ code: "CP2", organizer: organizer.user, format: "Competition", capacity: 3 });
    const cap = await createUser();
    const mate = await createUser();
    const solo = await formTeam(cap, "CP2", "Solo");
    assert.equal((await cap.api("post", `/api/teams/${solo}/entry`)).status, 400);

    await cap.api("post", `/api/teams/${solo}/invitations`, { email: mate.user.email });
    const inv = await Invitation.findOne({ recipient: mate.user._id });
    await mate.api("post", `/api/invitations/${inv._id}/accept`);
    assert.equal((await cap.api("post", `/api/teams/${solo}/leave`)).status, 409);
    assert.equal((await cap.api("post", `/api/teams/${solo}/transfer`, { memberId: mate.user._id })).status, 200);
    assert.equal((await cap.api("post", `/api/teams/${solo}/leave`)).status, 200);
    assert.equal(String((await Team.findById(solo)).captain), String(mate.user._id));
  });
});

describe("waiting list and settlement", () => {
  test("queue order is division C, A, B then earliest request, even in the same minute", async () => {
    await createEvent({ code: "Q1", organizer: organizer.user, capacity: 1 });
    const holder = await createUser();
    await enterWorkshop(holder, "Q1");
    const b = await createUser({ division: "B" });
    const a = await createUser({ division: "A" });
    const c1 = await createUser({ division: "C" });
    const c2 = await createUser({ division: "C" });
    for (const p of [b, a, c1, c2]) await enterWorkshop(p, "Q1");

    const { claims } = (await organizer.api("get", "/api/events/Q1/monitor")).body;
    assert.deepEqual(claims.map((c) => c.roster[0].id), [c1, c2, a, b].map((p) => String(p.user._id)));

    const holderEntry = await Entry.findOne({ eventCode: "Q1", status: "Confirmed" });
    await holder.api("post", `/api/entries/${holderEntry._id}/withdraw`);
    assert.equal(await statusOf(c1, "Q1"), "Confirmed");
    const promoted = await Entry.findOne({ eventCode: "Q1", "roster.user": c1.user._id });
    assert.ok(promoted.submittedAt < promoted.confirmedAt || promoted.submittedAt.getTime() === promoted.confirmedAt.getTime());
  });

  test("a blocked claim keeps its position while the next eligible claim is promoted", async () => {
    await createEvent({ code: "BLK", organizer: organizer.user, capacity: 1 });
    const holder = await createUser();
    await enterWorkshop(holder, "BLK");
    const blocked = await createUser({ name: "Blocked", division: "C" });
    await fillAllowance(blocked);
    const next = await createUser({ division: "B" });
    await enterWorkshop(blocked, "BLK");
    await enterWorkshop(next, "BLK");

    const holderEntry = await Entry.findOne({ eventCode: "BLK", status: "Confirmed" });
    await holder.api("post", `/api/entries/${holderEntry._id}/withdraw`);
    assert.equal(await statusOf(next, "BLK"), "Confirmed");

    const { claims } = (await organizer.api("get", "/api/events/BLK/monitor")).body;
    assert.equal(claims[0].roster[0].name, "Blocked");
    assert.equal(claims[0].blockingMembers[0].name, "Blocked");
  });

  test("freed allowance is settled by earliest closing time, ties by event code as text", async () => {
    const r = await createUser({ name: "Racer" });
    await fillAllowance(r, 4);
    // W9 and W10 close together (text order: "W10" < "W9"); LATE closes later.
    for (const [code, closesAt] of [["W9", at(1, "12:00")], ["W10", at(1, "12:00")], ["LATE", at(2, "12:00")]]) {
      await createEvent({ code, organizer: organizer.user, capacity: 1, closesAt });
      const filler = await createUser();
      await enterWorkshop(filler, code);
      assert.equal((await enterWorkshop(r, code)).body.entry.status, "Waiting");
      const fillerEntry = await Entry.findOne({ eventCode: code, status: "Confirmed" });
      await filler.api("post", `/api/entries/${fillerEntry._id}/withdraw`); // vacancy stays: R is blocked
    }
    assert.equal(await statusOf(r, "W10"), "Waiting");

    // R withdraws one confirmation: exactly one allowance slot is free.
    const own = await Entry.findOne({ "roster.user": r.user._id, status: "Confirmed" });
    await r.api("post", `/api/entries/${own._id}/withdraw`);
    assert.equal(await statusOf(r, "W10"), "Confirmed");
    assert.equal(await statusOf(r, "W9"), "Waiting");
    assert.equal(await statusOf(r, "LATE"), "Waiting");
  });
});

describe("withdrawal", () => {
  test("owner needs a reason, other organizers are refused, repeats have no effect", async () => {
    await createEvent({ code: "WD", organizer: organizer.user, capacity: 2 });
    const p = await createUser();
    const entry = (await enterWorkshop(p, "WD")).body.entry;
    const stranger = await createUser({ role: ROLES.ORGANIZER });

    assert.equal((await stranger.api("post", `/api/entries/${entry.id}/withdraw`, { reason: "x" })).status, 403);
    assert.equal((await organizer.api("post", `/api/entries/${entry.id}/withdraw`, {})).status, 400);
    assert.equal((await organizer.api("post", `/api/entries/${entry.id}/withdraw`, { reason: "Venue change" })).status, 200);

    const notices = await Notification.countDocuments();
    assert.equal((await p.api("post", `/api/entries/${entry.id}/withdraw`)).status, 409);
    assert.equal(await Notification.countDocuments(), notices);
    const notice = await Notification.findOne({ recipient: p.user._id, action: "Entry withdrawn" });
    assert.match(notice.detail, /Venue change/);
  });
});

describe("festival clock", () => {
  test("every closing crossed by one advance expires waiting entries and invitations", async () => {
    const admin = await createUser({ role: ROLES.ADMIN });
    await createEvent({ code: "C1", organizer: organizer.user, capacity: 1, closesAt: at(0, "12:00") });
    await createEvent({ code: "C2", organizer: organizer.user, format: "Competition", capacity: 1, closesAt: at(0, "14:00") });
    const p = await createUser();
    const q = await createUser();
    await enterWorkshop(p, "C1");
    await enterWorkshop(q, "C1");

    // C2: team "First" holds the only place, so "Waiters" waits; "Open" has a pending invite.
    const firstCap = await createUser();
    const firstTeam = await formTeam(firstCap, "C2", "First", [await createUser()]);
    assert.equal((await firstCap.api("post", `/api/teams/${firstTeam}/entry`)).body.entry.status, "Confirmed");

    const cap = await createUser();
    const teamId = await formTeam(cap, "C2", "Waiters", [await createUser()]);
    assert.equal((await cap.api("post", `/api/teams/${teamId}/entry`)).body.entry.status, "Waiting");

    const openCap = await createUser();
    const openTeam = await formTeam(openCap, "C2", "Open");
    await openCap.api("post", `/api/teams/${openTeam}/invitations`, { email: (await createUser()).user.email });
    assert.equal(await Invitation.countDocuments({ status: "Pending" }), 1);

    const res = await admin.api("patch", "/api/festival/clock", { clock: at(0, "15:00") });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.closedEvents, ["C1", "C2"]);
    assert.equal(await statusOf(q, "C1"), "Expired");
    assert.equal(await statusOf(p, "C1"), "Confirmed");
    assert.equal(await statusOf(cap, "C2"), "Expired");
    assert.equal((await Team.findById(teamId)).locked, false, "waiting teams unlock at closing");
    assert.equal(await Invitation.countDocuments({ status: "Pending" }), 0);
    assert.equal(await Notification.countDocuments({ recipient: q.user._id, action: "Waiting list expired" }), 1);
  });
});

describe("simultaneous requests", () => {
  test("racing for the last place yields exactly one confirmation", async () => {
    await createEvent({ code: "RACE", organizer: organizer.user, capacity: 1 });
    const people = await Promise.all(Array.from({ length: 6 }, () => createUser()));
    const results = await Promise.all(people.map((p) => enterWorkshop(p, "RACE")));
    assert.ok(results.every((r) => r.status === 201));
    assert.equal(await Entry.countDocuments({ eventCode: "RACE", status: "Confirmed" }), 1);
    assert.equal(await Entry.countDocuments({ eventCode: "RACE", status: "Waiting" }), 5);
  });

  test("duplicate submissions never create a second active entry", async () => {
    await createEvent({ code: "DUP", organizer: organizer.user, capacity: 5 });
    const p = await createUser();
    await Promise.all(Array.from({ length: 5 }, () => enterWorkshop(p, "DUP")));
    assert.equal(await Entry.countDocuments({ eventCode: "DUP" }), 1);
  });

  test("simultaneous requests cannot exceed the allowance", async () => {
    const p = await createUser();
    await fillAllowance(p, 3);
    for (const code of ["S1", "S2", "S3"]) await createEvent({ code, organizer: organizer.user, capacity: 5 });
    await Promise.all(["S1", "S2", "S3"].map((code) => enterWorkshop(p, code)));
    assert.equal(await Entry.countDocuments({ "roster.user": p.user._id, status: "Confirmed" }), 4);
  });

  test("a failed action rolls back every record and notice", async () => {
    const p = await createUser();
    const event = await createEvent({ code: "RB", organizer: organizer.user });
    await assert.rejects(
      runExclusive(async ({ now }) => {
        await notify([p.user._id], { action: "Entry confirmed", event, at: now });
        throw new Error("boom");
      })
    );
    assert.equal(await Notification.countDocuments(), 0);
  });
});

describe("notices", () => {
  test("read state and unread count persist", async () => {
    await createEvent({ code: "N1", organizer: organizer.user, capacity: 1 });
    const p = await createUser();
    await enterWorkshop(p, "N1");
    let list = (await p.api("get", "/api/notifications")).body;
    assert.equal(list.unreadCount, 1);
    assert.equal(list.notifications[0].action, "Entry confirmed");
    await p.api("patch", `/api/notifications/${list.notifications[0].id}/read`);
    list = (await p.api("get", "/api/notifications")).body;
    assert.equal(list.unreadCount, 0);
    assert.equal(list.notifications[0].read, true);
  });
});

describe("Task 3 scheduling and payments", () => {
  test("venue allocation and exact simulated payment are enforced", async () => {
    const admin = await createUser({ name: "Admin Task 3", role: ROLES.ADMIN });
    const participant = await createUser({ name: "Paid Participant" });
    await createEvent({ code: "T3WS", organizer: organizer.user, capacity: 2, fee: 1001 });

    const venueResult = await admin.api("post", "/api/venues", { code: "HALL1", name: "Hall One", seats: 100 });
    assert.equal(venueResult.status, 200);
    const venue = await Venue.findOne({ code: "HALL1" });

    const allocation = await organizer.api("patch", "/api/events/T3WS/allocate", {
      venueId: String(venue._id),
      sessionDay: 1,
      sessionStart: at(0, "10:00").toISOString(),
      sessionEnd: at(0, "11:00").toISOString(),
      expectedVersion: 0,
    });
    assert.equal(allocation.status, 200, allocation.body.message);

    const entryResult = await enterWorkshop(participant, "T3WS");
    assert.equal(entryResult.status, 201);
    const entry = entryResult.body.entry;
    assert.equal(entry.charge, 801, "confirmation in the discounted half rounds to the nearest rupee");

    const wrong = await participant.api("post", `/api/entries/${entry.id}/payments`, { reference: "PAY-T3-1", amount: 800 });
    assert.equal(wrong.status, 400);
    const pending = await participant.api("post", `/api/entries/${entry.id}/payments`, { reference: " PAY-T3-1 ", amount: 801 });
    assert.equal(pending.status, 200);
    const paymentId = pending.body.payment._id;
    assert.equal((await Payment.findById(paymentId)).referenceNormalized, "PAY-T3-1");

    const duplicate = await participant.api("post", `/api/entries/${entry.id}/payments`, { reference: "PAY-T3-2", amount: 801 });
    assert.equal(duplicate.status, 409);
    const verified = await admin.api("patch", `/api/payments/${paymentId}/review`, { decision: "verify" });
    assert.equal(verified.status, 200);
    assert.equal((await Entry.findById(entry.id)).balance, 0);

    const second = await participant.api("post", `/api/entries/${entry.id}/payments`, { reference: "PAY-T3-3", amount: 0 });
    assert.equal(second.status, 409);
  });
});
