import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { demoAccounts, env } from "../config/env.js";
import { DIVISIONS, ROLES } from "../config/constants.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { badRequest, conflict, HttpError, notFound } from "../utils/httpError.js";
import { userView } from "../views/userView.js";

const session = (user) => ({
  token: jwt.sign({ id: user._id }, env.jwtSecret, { expiresIn: "8h" }),
  user: userView(user),
});

/** POST /api/auth/register — public participant sign-up. */
export const register = asyncHandler(async (req, res) => {
  const { name, email, password, university, division } = req.body;
  if (!name?.trim() || !email?.trim() || !password || !university?.trim() || !DIVISIONS.includes(division)) {
    throw badRequest("Complete all fields. Division must be A, B or C.");
  }
  if (password.length < 8) throw badRequest("Password must contain at least 8 characters.");
  const normalized = email.trim().toLowerCase();
  if (await User.exists({ email: normalized })) throw conflict("This email is already registered.");

  const user = await User.create({
    name: name.trim(),
    email: normalized,
    passwordHash: await bcrypt.hash(password, 12),
    university: university.trim(),
    division,
    role: ROLES.PARTICIPANT,
  });
  res.status(201).json(session(user));
});

/** POST /api/auth/login */
export const login = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email?.trim().toLowerCase() }).select("+passwordHash");
  if (!user || !(await bcrypt.compare(req.body.password || "", user.passwordHash))) {
    throw new HttpError(401, "Email or password is incorrect.");
  }
  res.json(session(user));
});

/** GET /api/auth/me */
export const me = (req, res) => res.json({ user: userView(req.user) });

/** GET /api/auth/demo — demo accounts offered for one-click sign-in (empty when disabled). */
export const listDemoAccounts = (_req, res) =>
  res.json({ accounts: demoAccounts().map(({ key, label, email }) => ({ key, label, email })) });

/** POST /api/auth/demo { account } — one-click sign-in as a configured demo account. */
export const demoLogin = asyncHandler(async (req, res) => {
  const account = demoAccounts().find((a) => a.key === req.body.account);
  if (!account) throw notFound("Demo sign-in is not available.");
  const user = await User.findOne({ email: account.email.toLowerCase() });
  if (!user) throw notFound("This demo account has not been created yet.");
  res.json(session(user));
});
