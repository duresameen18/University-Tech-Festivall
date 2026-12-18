import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";

const publicUser = user => ({ id: user._id, name: user.name, email: user.email, university: user.university, division: user.division, role: user.role });

export async function register(req, res) {
  const { name, email, password, university, division } = req.body;
  if (!name?.trim() || !email?.trim() || !password || !university?.trim() || !["A","B","C"].includes(division))
    return res.status(400).json({ message: "Complete all fields. Division must be A, B or C." });
  if (password.length < 8) return res.status(400).json({ message: "Password must contain at least 8 characters." });
  const normalized = email.trim().toLowerCase();
  if (await User.findOne({ email: normalized })) return res.status(409).json({ message: "This email is already registered." });
  const user = await User.create({ name: name.trim(), email: normalized, passwordHash: await bcrypt.hash(password, 12), university: university.trim(), division, role: "Participant" });
  const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: "8h" });
  res.status(201).json({ token, user: publicUser(user) });
}
export async function login(req, res) {
  const email = req.body.email?.trim().toLowerCase();
  const user = await User.findOne({ email }).select("+passwordHash");
  if (!user || !(await bcrypt.compare(req.body.password || "", user.passwordHash)))
    return res.status(401).json({ message: "Email or password is incorrect." });
  const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: "8h" });
  res.json({ token, user: publicUser(user) });
}
export async function me(req, res) { res.json({ user: publicUser(req.user) }); }
