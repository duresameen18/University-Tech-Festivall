import bcrypt from "bcryptjs";
import User from "../models/User.js";
import { ROLES } from "../config/constants.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { badRequest, conflict } from "../utils/httpError.js";
import { userView } from "../views/userView.js";

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** GET /api/users?q=&role= — admin search. */
export const listUsers = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  const q = req.query.q?.trim();
  if (q) filter.$or = [{ name: new RegExp(escapeRegex(q), "i") }, { email: new RegExp(escapeRegex(q), "i") }];
  const users = await User.find(filter).sort({ name: 1 });
  res.json({ users: users.map(userView) });
});

/** POST /api/users — admin creates organizer or judge accounts. */
export const createUser = asyncHandler(async (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name?.trim() || !email?.trim() || !password || ![ROLES.ORGANIZER, ROLES.JUDGE].includes(role)) {
    throw badRequest("Provide name, email, password and the Organizer or Judge role.");
  }
  if (password.length < 8) throw badRequest("Password must contain at least 8 characters.");
  const normalized = email.trim().toLowerCase();
  if (await User.exists({ email: normalized })) throw conflict("This email is already in use.");

  const user = await User.create({ name: name.trim(), email: normalized, passwordHash: await bcrypt.hash(password, 12), role });
  res.status(201).json({ user: userView(user) });
});

/** GET /api/users/counts — accounts per role. */
export const userCounts = asyncHandler(async (_req, res) => {
  const rows = await User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]);
  res.json({ counts: Object.fromEntries(rows.map((row) => [row._id, row.count])) });
});

/** PUT /api/users/profile — participants edit their name and university. */
export const updateProfile = asyncHandler(async (req, res) => {
  const { name, university } = req.body;
  if (!name?.trim() || !university?.trim()) throw badRequest("Name and university are required.");
  req.user.name = name.trim();
  req.user.university = university.trim();
  await req.user.save();
  res.json({ user: userView(req.user) });
});
