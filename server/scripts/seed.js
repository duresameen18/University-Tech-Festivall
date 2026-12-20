/**
 * Idempotent demo setup. Creates (only if missing) the administrator, two organizers,
 * one participant, the festival, and one open workshop + one open competition.
 * All credentials come from server/.env — nothing secret is stored in the repository.
 *
 *   npm run seed
 */
import bcrypt from "bcryptjs";
import { connectDB, disconnectDB } from "../src/config/db.js";
import { ROLES, TIMEZONE_OFFSET } from "../src/config/constants.js";
import Event from "../src/models/Event.js";
import Festival from "../src/models/Festival.js";
import User from "../src/models/User.js";

const required = (key) => {
  const value = process.env[key]?.trim();
  if (!value) throw new Error(`Set ${key} in server/.env before seeding.`);
  return value;
};

async function ensureUser({ name, emailKey, passwordKey, role, division = "A", university = "" }) {
  const email = required(emailKey).toLowerCase();
  const existing = await User.findOne({ email });
  if (existing) {
    console.log(`• ${role} exists: ${email}`);
    return existing;
  }
  const user = await User.create({ name, email, role, division, university, passwordHash: await bcrypt.hash(required(passwordKey), 12) });
  console.log(`✓ ${role} created: ${email}`);
  return user;
}

async function ensureEvent(data) {
  if (await Event.exists({ code: data.code })) return console.log(`• Event exists: ${data.code}`);
  await Event.create(data);
  console.log(`✓ Event created and published: ${data.code}`);
}

await connectDB();

const admin = await ensureUser({ name: "Festival Administrator", emailKey: "ADMIN_EMAIL", passwordKey: "ADMIN_PASSWORD", role: ROLES.ADMIN });
const organizer1 = await ensureUser({ name: "Organizer One", emailKey: "ORGANIZER1_EMAIL", passwordKey: "ORGANIZER1_PASSWORD", role: ROLES.ORGANIZER });
const organizer2 = await ensureUser({ name: "Organizer Two", emailKey: "ORGANIZER2_EMAIL", passwordKey: "ORGANIZER2_PASSWORD", role: ROLES.ORGANIZER });
await ensureUser({ name: "Demo Participant", emailKey: "PARTICIPANT_EMAIL", passwordKey: "PARTICIPANT_PASSWORD", role: ROLES.PARTICIPANT, division: "C", university: "COMSATS University Islamabad" });
for (let i = 1; i <= 3; i++) {
  const emailKey = `JUDGE${i}_EMAIL`;
  const passwordKey = `JUDGE${i}_PASSWORD`;
  if (process.env[emailKey]?.trim()) {
    await ensureUser({ name: `Festival Judge ${i}`, emailKey, passwordKey, role: ROLES.JUDGE });
  }
}

const firstDate = process.env.FESTIVAL_FIRST_DATE || "2027-03-01";
const at = (dayOffset, time) => {
  const d = new Date(`${firstDate}T${time}:00${TIMEZONE_OFFSET}`);
  return new Date(d.getTime() + dayOffset * 86_400_000);
};

if (!(await Festival.exists({}))) {
  // Clock sits inside day 1 so both demo events are open for registration.
  await Festival.create({ title: "University Technology Festival", firstDate, clock: at(0, "10:00"), datesLocked: true });
  console.log(`✓ Festival configured (first date ${firstDate}, clock day 1 10:00 PKT)`);
} else {
  console.log("• Festival exists");
}

await ensureEvent({
  code: "WS101", title: "Hands-on Web APIs", format: "Workshop", capacity: 20, fee: 1500,
  description: "Build and deploy a REST API with Node.js and Express in one afternoon.",
  opensAt: at(0, "09:00"), closesAt: at(2, "18:00"), organizer: organizer1._id, published: true,
});
await ensureEvent({
  code: "CP201", title: "Code Sprint Challenge", format: "Competition", capacity: 10, fee: 3000,
  description: "Teams of two to four solve algorithmic problems against the clock.",
  opensAt: at(0, "09:00"), closesAt: at(2, "18:00"), organizer: organizer2._id, published: true,
});

console.log(`\nDone. Admin: ${admin.email}`);
await disconnectDB();
