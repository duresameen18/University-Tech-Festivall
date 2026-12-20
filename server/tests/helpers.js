/**
 * Test harness: an in-memory MongoDB replica set (transactions need one),
 * factories for users/events/festival, and an authenticated supertest client.
 */
import "./setupEnv.js";

import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import supertest from "supertest";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import app from "../src/app.js";
import { connectDB, disconnectDB } from "../src/config/db.js";
import { ROLES } from "../src/config/constants.js";
import Entry from "../src/models/Entry.js";
import Event from "../src/models/Event.js";
import Festival from "../src/models/Festival.js";
import Invitation from "../src/models/Invitation.js";
import Notification from "../src/models/Notification.js";
import Team from "../src/models/Team.js";
import User from "../src/models/User.js";
import Venue from "../src/models/Venue.js";
import Payment from "../src/models/Payment.js";
import Refund from "../src/models/Refund.js";
import Evaluation from "../src/models/Evaluation.js";
import Ranking from "../src/models/Ranking.js";
import Appeal from "../src/models/Appeal.js";
import Audit from "../src/models/Audit.js";
import Idempotency from "../src/models/Idempotency.js";

const MODELS = [User, Festival, Event, Team, Invitation, Entry, Notification, Venue, Payment, Refund, Evaluation, Ranking, Appeal, Audit, Idempotency];
let replSet;

export async function startDb() {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" },
    instanceOpts: [{ launchTimeout: 60_000 }],
  });
  await connectDB(replSet.getUri());
  await Promise.all(MODELS.map((model) => model.init()));
}

export async function stopDb() {
  await disconnectDB();
  await replSet?.stop();
}

export async function resetDb() {
  await Promise.all(MODELS.map((model) => model.deleteMany({})));
}

export const FIRST_DATE = "2027-03-01";
/** Pakistan-time instant on festival day `day` (0-based) at "HH:MM". */
export const at = (day, time) => new Date(new Date(`${FIRST_DATE}T${time}:00+05:00`).getTime() + day * 86_400_000);

export const createFestival = (clock = at(0, "10:00")) =>
  Festival.create({ title: "Test Festival", firstDate: FIRST_DATE, clock, datesLocked: true });

let hash;
let counter = 0;
/** Creates a user and returns { user, token, api } where api(method, url, body) is authenticated. */
export async function createUser({ name, division = "A", role = ROLES.PARTICIPANT } = {}) {
  hash ||= await bcrypt.hash("password123", 4);
  counter += 1;
  const label = name || `User${counter}`;
  const user = await User.create({ name: label, email: `${label.toLowerCase()}${counter}@test.pk`, passwordHash: hash, division, role, university: "Test" });
  const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET);
  const api = (method, url, body) => supertest(app)[method](url).set("Authorization", `Bearer ${token}`).send(body);
  return { user, token, api };
}

export function createEvent({ code, organizer, format = "Workshop", capacity = 1, closesAt = at(2, "18:00"), opensAt = at(0, "09:00"), fee = 1000 }) {
  return Event.create({ code, title: `${code} title`, description: "Test event", format, capacity, fee, opensAt, closesAt, organizer: organizer._id, published: true });
}

export const guest = () => supertest(app);
export { Entry, Event, Festival, Invitation, Notification, Team, User, Venue, Payment, Refund, Evaluation, Ranking, Appeal, Audit, Idempotency, mongoose };
