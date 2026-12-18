/**
 * Endpoint coverage: validation, permissions and edge cases for every route.
 * (Allocation and queue rules are covered in rules.test.js.)
 */
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { ROLES } from "../src/config/constants.js";
import {
  at, createEvent, createFestival, createUser, Entry, Festival, guest, Invitation, Notification, resetDb, startDb, stopDb, Team,
} from "./helpers.js";

before(startDb);
after(stopDb);

let admin;
let organizer;
beforeEach(async () => {
  await resetDb();
  await createFestival();
  admin = await createUser({ name: "Admin", role: ROLES.ADMIN });
  organizer = await createUser({ name: "Org", role: ROLES.ORGANIZER });
});

const eventBody = (overrides = {}) => ({
  code: "NEW1", title: "New", description: "Desc", format: "Workshop", capacity: 5, fee: 500,
  opensAt: at(1, "09:00").toISOString(), closesAt: at(1, "17:00").toISOString(), ...overrides,
});

async function teamWith(captain, code, name, members = []) {
  const res = await captain.api("post", "/api/teams", { eventCode: code, name });
  assert.equal(res.status, 201, res.body.message);
  for (const m of members) {
    await captain.api("post", `/api/teams/${res.body.team.id}/invitations`, { email: m.user.email });
    const inv = await Invitation.findOne({ team: res.body.team.id, recipient: m.user._id, status: "Pending" });
    assert.equal((await m.api("post", `/api/invitations/${inv._id}/accept`)).status, 200);
  }
  return res.body.team.id;
}

describe("health and auth", () => {
  test("health check responds", async () => {
    const res = await guest().get("/api/health");
    assert.deepEqual(res.body, { ok: true, message: "Festival API is running" });
  });

  test("register validates input and rejects duplicate emails", async () => {
    const valid = { name: "Zara", email: "zara@test.pk", password: "longenough", university: "CUI", division: "C" };
    assert.equal((await guest().post("/api/auth/register").send({ ...valid, division: "D" })).status, 400);
    assert.equal((await guest().post("/api/auth/register").send({ ...valid, password: "short" })).status, 400);
    assert.equal((await guest().post("/api/auth/register").send({ ...valid, name: " " })).status, 400);
    const ok = await guest().post("/api/auth/register").send(valid);
    assert.equal(ok.status, 201);
    assert.equal(ok.body.user.role, "Participant");
    assert.equal(ok.body.user.passwordHash, undefined);
    assert.equal((await guest().post("/api/auth/register").send({ ...valid, email: "ZARA@test.pk" })).status, 409);
  });

  test("login, me and invalid sessions", async () => {
    await guest().post("/api/auth/register").send({ name: "Omar", email: "omar@test.pk", password: "password123", university: "CUI", division: "A" });
    assert.equal((await guest().post("/api/auth/login").send({ email: "omar@test.pk", password: "wrong-pass" })).status, 401);
    const login = await guest().post("/api/auth/login").send({ email: " OMAR@test.pk ", password: "password123" });
    assert.equal(login.status, 200);
    const me = await guest().get("/api/auth/me").set("Authorization", `Bearer ${login.body.token}`);
    assert.equal(me.body.user.email, "omar@test.pk");
    assert.equal((await guest().get("/api/auth/me")).status, 401);
    assert.equal((await guest().get("/api/auth/me").set("Authorization", "Bearer nonsense")).status, 401);
  });

  test("one-click demo sign-in works only while DEMO_LOGIN is on", async () => {
    process.env.ADMIN_EMAIL = admin.user.email;
    delete process.env.DEMO_LOGIN;
    assert.deepEqual((await guest().get("/api/auth/demo")).body.accounts, []);
    assert.equal((await guest().post("/api/auth/demo").send({ account: "admin" })).status, 404);

    process.env.DEMO_LOGIN = "true";
    const listed = (await guest().get("/api/auth/demo")).body.accounts;
    assert.deepEqual(listed.map((a) => a.key), ["admin"]);
    assert.equal(listed[0].password, undefined);
    const res = await guest().post("/api/auth/demo").send({ account: "admin" });
    assert.equal(res.body.user.role, "Admin");
    assert.ok(res.body.token);
    assert.equal((await guest().post("/api/auth/demo").send({ account: "nobody" })).status, 404);
    delete process.env.DEMO_LOGIN;
  });

  test("unknown API routes return 404 JSON", async () => {
    const res = await guest().get("/api/nope");
    assert.equal(res.status, 404);
    assert.ok(res.body.message);
  });
});

describe("users", () => {
  test("admin lists, searches, filters and counts users", async () => {
    await createUser({ name: "Searchable" });
    assert.equal((await admin.api("get", "/api/users")).body.users.length, 3);
    assert.equal((await admin.api("get", "/api/users?q=search")).body.users[0].name, "Searchable");
    assert.equal((await admin.api("get", "/api/users?role=Organizer")).body.users.length, 1);
    assert.equal((await admin.api("get", "/api/users?q=(")).status, 200, "regex input is escaped");
    const counts = (await admin.api("get", "/api/users/counts")).body.counts;
    assert.deepEqual(counts, { Admin: 1, Organizer: 1, Participant: 1 });
  });

  test("admin creates organizers and judges only; others are refused", async () => {
    const body = { name: "New Org", email: "neworg@test.pk", password: "password123", role: "Organizer" };
    assert.equal((await admin.api("post", "/api/users", { ...body, role: "Admin" })).status, 400);
    assert.equal((await admin.api("post", "/api/users", { ...body, password: "short" })).status, 400);
    assert.equal((await admin.api("post", "/api/users", body)).status, 201);
    assert.equal((await admin.api("post", "/api/users", body)).status, 409);
    assert.equal((await admin.api("post", "/api/users", { ...body, email: "judge@test.pk", role: "Judge" })).status, 201);
    assert.equal((await organizer.api("get", "/api/users")).status, 403);
    assert.equal((await organizer.api("post", "/api/users", body)).status, 403);
  });

  test("participants update their own profile", async () => {
    const p = await createUser();
    assert.equal((await p.api("put", "/api/users/profile", { name: "", university: "X" })).status, 400);
    const res = await p.api("put", "/api/users/profile", { name: "Renamed", university: "NUST" });
    assert.equal(res.body.user.name, "Renamed");
    assert.equal((await organizer.api("put", "/api/users/profile", { name: "A", university: "B" })).status, 403);
  });
});

describe("festival", () => {
  test("public read; admin configures title; locked dates cannot change", async () => {
    assert.equal((await guest().get("/api/festival")).body.festival.firstDate, "2027-03-01");
    const ok = await admin.api("put", "/api/festival", { title: "Renamed Fest", firstDate: "2027-03-01" });
    assert.equal(ok.body.festival.title, "Renamed Fest");
    assert.equal((await admin.api("put", "/api/festival", { title: "X", firstDate: "2027-04-01" })).status, 400);
    assert.equal((await admin.api("put", "/api/festival", { title: "", firstDate: "2027-03-01" })).status, 400);
    assert.equal((await organizer.api("put", "/api/festival", { title: "X", firstDate: "2027-03-01" })).status, 403);
  });

  test("first configuration requires a clock before the first day", async () => {
    await Festival.deleteMany({});
    const body = { title: "Fest", firstDate: "2027-05-01" };
    assert.equal((await admin.api("put", "/api/festival", { ...body, clock: "2027-05-02T10:00:00+05:00" })).status, 400);
    const res = await admin.api("put", "/api/festival", { ...body, clock: "2027-04-30T10:00:00+05:00" });
    assert.equal(res.status, 201);
  });

  test("the clock only moves forward and only for admins", async () => {
    assert.equal((await admin.api("patch", "/api/festival/clock", { clock: at(0, "09:00") })).status, 400);
    assert.equal((await admin.api("patch", "/api/festival/clock", { clock: "not a date" })).status, 400);
    assert.equal((await organizer.api("patch", "/api/festival/clock", { clock: at(0, "11:00") })).status, 403);
    const res = await admin.api("patch", "/api/festival/clock", { clock: at(0, "11:00") });
    assert.equal(new Date(res.body.festival.clock).getTime(), at(0, "11:00").getTime());
  });

  test("actions are refused before the festival is configured", async () => {
    await Festival.deleteMany({});
    const p = await createUser();
    assert.equal((await p.api("post", "/api/entries", { eventCode: "X" })).status, 400);
    assert.equal((await guest().get("/api/events")).status, 400);
  });
});

describe("events", () => {
  test("creation validates every field", async () => {
    const cases = [
      { code: "bad code" }, { title: " " }, { format: "Talk" }, { capacity: 0 }, { capacity: 29 }, { capacity: 2.5 },
      { fee: -1 }, { fee: 4501 }, { closesAt: at(1, "08:00").toISOString() },
      { opensAt: at(-1, "09:00").toISOString() }, { closesAt: at(3, "09:00").toISOString() },
    ];
    for (const override of cases) {
      assert.equal((await organizer.api("post", "/api/events", eventBody(override))).status, 400, JSON.stringify(override));
    }
    assert.equal((await organizer.api("post", "/api/events", eventBody())).status, 201);
    assert.equal((await organizer.api("post", "/api/events", eventBody())).status, 409);
    assert.equal((await (await createUser()).api("post", "/api/events", eventBody({ code: "P1" }))).status, 403);
  });

  test("drafts are visible only to their owner and admins", async () => {
    await organizer.api("post", "/api/events", eventBody({ code: "DRAFT" }));
    const other = await createUser({ role: ROLES.ORGANIZER });
    assert.equal((await guest().get("/api/events/DRAFT")).status, 404);
    assert.equal((await other.api("get", "/api/events/DRAFT")).status, 404);
    assert.equal((await organizer.api("get", "/api/events/DRAFT")).body.event.state, "Draft");
    assert.equal((await admin.api("get", "/api/events/DRAFT")).status, 200);
    assert.equal((await guest().get("/api/events")).body.events.length, 0);
    assert.equal((await organizer.api("get", "/api/events?mine=true")).body.events.length, 1);
    assert.equal((await other.api("get", "/api/events?mine=true")).body.events.length, 0);
    assert.equal((await guest().get("/api/events?mine=true")).status, 403);
  });

  test("publishing works only before opening, by the owner", async () => {
    await organizer.api("post", "/api/events", eventBody({ code: "PUB" }));
    const other = await createUser({ role: ROLES.ORGANIZER });
    assert.equal((await other.api("patch", "/api/events/PUB/publish", { published: true })).status, 403);
    const res = await organizer.api("patch", "/api/events/PUB/publish", { published: true });
    assert.equal(res.body.event.published, true);
    assert.equal((await organizer.api("patch", "/api/events/PUB/publish", { published: false })).body.event.published, false);

    await createEvent({ code: "LIVE", organizer: organizer.user }); // already open at the clock
    assert.equal((await organizer.api("patch", "/api/events/LIVE/publish", { published: false })).status, 400);
  });

  test("at most two published same-fee workshops may be open at once", async () => {
    for (const code of ["F1", "F2", "F3"]) await organizer.api("post", "/api/events", eventBody({ code }));
    assert.equal((await organizer.api("patch", "/api/events/F1/publish", { published: true })).status, 200);
    assert.equal((await organizer.api("patch", "/api/events/F2/publish", { published: true })).status, 200);
    assert.equal((await organizer.api("patch", "/api/events/F3/publish", { published: true })).status, 409);
    assert.equal((await organizer.api("put", "/api/events/F3", { fee: 600 })).status, 200);
    assert.equal((await organizer.api("patch", "/api/events/F3/publish", { published: true })).status, 200);
  });

  test("once open, only title and description can be edited; only by the owner", async () => {
    await createEvent({ code: "OPEN", organizer: organizer.user, capacity: 3 });
    const res = await organizer.api("put", "/api/events/OPEN", { title: "Renamed", capacity: 20 });
    assert.equal(res.body.event.title, "Renamed");
    assert.equal(res.body.event.capacity, 3);
    const other = await createUser({ role: ROLES.ORGANIZER });
    assert.equal((await other.api("put", "/api/events/OPEN", { title: "Hijack" })).status, 403);
    assert.equal((await organizer.api("put", "/api/events/MISSING", { title: "x" })).status, 404);
  });

  test("event list shows vacancies, queue size and the participant's status", async () => {
    await createEvent({ code: "STAT", organizer: organizer.user, capacity: 1 });
    const a = await createUser();
    const b = await createUser();
    await a.api("post", "/api/entries", { eventCode: "STAT" });
    await b.api("post", "/api/entries", { eventCode: "STAT" });
    const [event] = (await a.api("get", "/api/events")).body.events;
    assert.deepEqual([event.occupancy, event.vacancies, event.queueSize, event.myStatus], [1, 0, 1, "Confirmed"]);
    assert.equal((await guest().get("/api/events")).body.events[0].myStatus, undefined);
  });

  test("organizers inspect only their own events", async () => {
    await createEvent({ code: "MINE", organizer: organizer.user });
    const other = await createUser({ role: ROLES.ORGANIZER });
    assert.equal((await organizer.api("get", "/api/events/MINE/monitor")).status, 200);
    assert.equal((await admin.api("get", "/api/events/MINE/monitor")).status, 200);
    assert.equal((await other.api("get", "/api/events/MINE/monitor")).status, 403);
    assert.equal((await (await createUser()).api("get", "/api/events/MINE/monitor")).status, 403);
  });
});

describe("entries", () => {
  test("workshop requests are refused for competitions, unknown, upcoming and closed events", async () => {
    await createEvent({ code: "COMP", organizer: organizer.user, format: "Competition" });
    await createEvent({ code: "SOON", organizer: organizer.user, opensAt: at(1, "09:00") });
    await createEvent({ code: "DONE", organizer: organizer.user, opensAt: at(0, "08:00"), closesAt: at(0, "09:00") });
    const p = await createUser();
    assert.equal((await p.api("post", "/api/entries", { eventCode: "COMP" })).status, 400);
    assert.equal((await p.api("post", "/api/entries", { eventCode: "NOPE" })).status, 404);
    assert.equal((await p.api("post", "/api/entries", { eventCode: "SOON" })).status, 400);
    assert.equal((await p.api("post", "/api/entries", { eventCode: "DONE" })).status, 400);
    assert.equal((await organizer.api("post", "/api/entries", { eventCode: "COMP" })).status, 403);
    assert.equal(await Entry.countDocuments(), 0);
  });

  test("withdrawing a waiting entry releases nothing; a fresh entry gets a new ID and no priority", async () => {
    await createEvent({ code: "W1", organizer: organizer.user, capacity: 1 });
    const holder = await createUser();
    const first = await createUser({ division: "A" });
    const second = await createUser({ division: "A" });
    await holder.api("post", "/api/entries", { eventCode: "W1" });
    const firstEntry = (await first.api("post", "/api/entries", { eventCode: "W1" })).body.entry;
    await second.api("post", "/api/entries", { eventCode: "W1" });

    await first.api("post", `/api/entries/${firstEntry.id}/withdraw`);
    assert.equal(await Entry.countDocuments({ eventCode: "W1", status: "Confirmed" }), 1);

    const again = (await first.api("post", "/api/entries", { eventCode: "W1" })).body.entry;
    assert.notEqual(again.entryId, firstEntry.entryId);
    const { claims } = (await organizer.api("get", "/api/events/W1/monitor")).body;
    assert.deepEqual(claims.map((c) => c.roster[0].id), [String(second.user._id), String(first.user._id)]);
  });

  test("withdrawal is refused after closing and for strangers", async () => {
    await createEvent({ code: "LATE", organizer: organizer.user, closesAt: at(0, "11:00") });
    const p = await createUser();
    const entry = (await p.api("post", "/api/entries", { eventCode: "LATE" })).body.entry;
    assert.equal((await (await createUser()).api("post", `/api/entries/${entry.id}/withdraw`)).status, 403);
    await admin.api("patch", "/api/festival/clock", { clock: at(0, "12:00") });
    assert.equal((await p.api("post", `/api/entries/${entry.id}/withdraw`)).status, 400);
    assert.equal((await p.api("post", "/api/entries/000000000000000000000000/withdraw")).status, 404);
    assert.equal((await p.api("get", "/api/entries/mine")).body.entries[0].status, "Confirmed", "confirmations stand after closing");
  });
});

describe("teams and invitations", () => {
  beforeEach(() => createEvent({ code: "CP", organizer: organizer.user, format: "Competition", capacity: 2 }));

  test("team creation rules", async () => {
    await createEvent({ code: "WS", organizer: organizer.user });
    const p = await createUser();
    assert.equal((await p.api("post", "/api/teams", { eventCode: "WS", name: "T" })).status, 404);
    assert.equal((await p.api("post", "/api/teams", { eventCode: "CP", name: " " })).status, 400);
    await teamWith(p, "CP", "Alpha");
    assert.equal((await p.api("post", "/api/teams", { eventCode: "CP", name: "Beta" })).status, 409, "one team per competition");
    assert.equal((await (await createUser()).api("post", "/api/teams", { eventCode: "CP", name: "ALPHA" })).status, 409, "names are unique");
    assert.equal((await organizer.api("post", "/api/teams", { eventCode: "CP", name: "Org" })).status, 403);
  });

  test("only members can view a team; my teams lists roster and status", async () => {
    const cap = await createUser();
    const id = await teamWith(cap, "CP", "Viewers");
    assert.equal((await (await createUser()).api("get", `/api/teams/${id}`)).status, 404);
    const [team] = (await cap.api("get", "/api/teams/mine")).body.teams;
    assert.equal(team.eventCode, "CP");
    assert.equal(team.captain.id, String(cap.user._id));
    assert.equal(team.registrationStatus, "Not entered");
  });

  test("invitation validation", async () => {
    const cap = await createUser();
    const other = await createUser();
    const id = await teamWith(cap, "CP", "Inviters");
    await teamWith(other, "CP", "Others");
    assert.equal((await cap.api("post", `/api/teams/${id}/invitations`, { email: "nobody@test.pk" })).status, 404);
    assert.equal((await cap.api("post", `/api/teams/${id}/invitations`, { email: organizer.user.email })).status, 404, "only participants");
    assert.equal((await cap.api("post", `/api/teams/${id}/invitations`, { email: cap.user.email })).status, 409);
    assert.equal((await cap.api("post", `/api/teams/${id}/invitations`, { email: other.user.email })).status, 409, "already in a team");
  });

  test("a team holds at most four members; invitations reserve no place", async () => {
    const cap = await createUser();
    const [a, b, c, d] = await Promise.all([createUser(), createUser(), createUser(), createUser()]);
    const id = await teamWith(cap, "CP", "Full", [a, b]);
    await cap.api("post", `/api/teams/${id}/invitations`, { email: c.user.email });
    await cap.api("post", `/api/teams/${id}/invitations`, { email: d.user.email });
    const invC = await Invitation.findOne({ recipient: c.user._id });
    const invD = await Invitation.findOne({ recipient: d.user._id });
    assert.equal((await c.api("post", `/api/invitations/${invC._id}/accept`)).status, 200);
    assert.equal((await d.api("post", `/api/invitations/${invD._id}/accept`)).status, 409, "team is full");
    assert.equal((await cap.api("post", `/api/teams/${id}/invitations`, { email: (await createUser()).user.email })).status, 409);
    assert.equal((await Team.findById(id)).members.length, 4);
  });

  test("only the recipient responds; decline and revoke notify the right person", async () => {
    const cap = await createUser();
    const guestUser = await createUser();
    const third = await createUser();
    const id = await teamWith(cap, "CP", "Notifiers");
    await cap.api("post", `/api/teams/${id}/invitations`, { email: guestUser.user.email });
    await cap.api("post", `/api/teams/${id}/invitations`, { email: third.user.email });
    const inv = await Invitation.findOne({ recipient: guestUser.user._id });
    const inv3 = await Invitation.findOne({ recipient: third.user._id });

    assert.equal((await third.api("post", `/api/invitations/${inv._id}/accept`)).status, 403);
    assert.equal((await guestUser.api("post", `/api/invitations/${inv._id}/decline`)).status, 200);
    assert.equal((await guestUser.api("post", `/api/invitations/${inv._id}/decline`)).status, 409, "already declined");
    assert.equal(await Notification.countDocuments({ recipient: cap.user._id, action: "Invitation declined" }), 1);

    assert.equal((await third.api("post", `/api/invitations/${inv3._id}/revoke`)).status, 403);
    assert.equal((await cap.api("post", `/api/invitations/${inv3._id}/revoke`)).status, 200);
    assert.equal(await Notification.countDocuments({ recipient: third.user._id, action: "Invitation revoked" }), 1);
    assert.equal(await Notification.countDocuments({ recipient: third.user._id, action: "Invitation received" }), 1);

    const mine = (await third.api("get", "/api/invitations/mine")).body;
    assert.equal(mine.received[0].status, "Revoked");
    assert.equal((await cap.api("get", "/api/invitations/mine")).body.sent.length, 2);
  });

  test("locked rosters refuse invitations, transfers and leaving; withdrawal unlocks", async () => {
    const cap = await createUser();
    const mate = await createUser();
    const id = await teamWith(cap, "CP", "Locked", [mate]);
    const entry = (await cap.api("post", `/api/teams/${id}/entry`)).body.entry;
    assert.equal((await cap.api("post", `/api/teams/${id}/invitations`, { email: (await createUser()).user.email })).status, 409);
    assert.equal((await cap.api("post", `/api/teams/${id}/transfer`, { memberId: mate.user._id })).status, 409);
    assert.equal((await mate.api("post", `/api/entries/${entry.id}/withdraw`)).status, 403, "only the recorded captain");
    assert.equal((await cap.api("post", `/api/entries/${entry.id}/withdraw`)).status, 200);
    assert.equal((await Team.findById(id)).locked, false);
    assert.equal((await mate.api("post", `/api/teams/${id}/leave`)).status, 200);
  });

  test("transfer validation and team changes after closing", async () => {
    const cap = await createUser();
    const mate = await createUser();
    const id = await teamWith(cap, "CP", "Movers", [mate]);
    assert.equal((await cap.api("post", `/api/teams/${id}/transfer`, { memberId: organizer.user._id })).status, 400);
    assert.equal((await cap.api("post", `/api/teams/${id}/transfer`, { memberId: cap.user._id })).status, 400);
    assert.equal((await mate.api("post", `/api/teams/${id}/transfer`, { memberId: mate.user._id })).status, 403);
    await admin.api("patch", "/api/festival/clock", { clock: at(2, "19:00") });
    assert.equal((await mate.api("post", `/api/teams/${id}/leave`)).status, 400);
    assert.equal((await cap.api("post", `/api/teams/${id}/entry`)).status, 400);
  });
});

describe("notifications", () => {
  test("mark all as read, ownership checks and organizers receive none", async () => {
    await createEvent({ code: "N", organizer: organizer.user, capacity: 2 });
    const p = await createUser();
    const other = await createUser();
    await p.api("post", "/api/entries", { eventCode: "N" });
    const [notice] = (await p.api("get", "/api/notifications")).body.notifications;
    assert.equal(notice.eventCode, "N");
    assert.match(notice.entryId, /^EN-\d{6}$/);
    assert.equal((await other.api("patch", `/api/notifications/${notice.id}/read`)).status, 404);
    assert.equal((await p.api("get", "/api/notifications/unread-count")).body.unreadCount, 1);
    assert.equal((await p.api("patch", "/api/notifications/read-all")).body.unreadCount, 0);
    assert.equal((await p.api("get", "/api/notifications/unread-count")).body.unreadCount, 0);
    assert.equal((await organizer.api("get", "/api/notifications")).body.notifications.length, 0);
  });
});
