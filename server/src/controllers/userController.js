import bcrypt from "bcryptjs";
import User from "../models/User.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
const safe = u => ({ id:u._id, name:u.name, email:u.email, university:u.university, division:u.division, role:u.role });
export const listUsers = asyncHandler(async (req,res) => {
  const q = req.query.q?.trim();
  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  if (q) filter.$or = [{ name: { $regex:q, $options:"i" } }, { email: { $regex:q, $options:"i" } }];
  const users = await User.find(filter).sort({ name:1 });
  res.json({ users:users.map(safe) });
});
export const createUser = asyncHandler(async (req,res) => {
  const { name,email,password,role,university="",division="A" } = req.body;
  if (!name?.trim() || !email?.trim() || !password || !["Organizer","Judge"].includes(role))
    return res.status(400).json({ message:"Provide name, email, password and Organizer or Judge role." });
  if (password.length < 8) return res.status(400).json({ message:"Password must contain at least 8 characters." });
  const normalized=email.trim().toLowerCase();
  if (await User.findOne({email:normalized})) return res.status(409).json({message:"Email is already used by another role."});
  const user=await User.create({name:name.trim(),email:normalized,passwordHash:await bcrypt.hash(password,12),role,university,division});
  res.status(201).json({user:safe(user)});
});
export const updateProfile = asyncHandler(async (req,res) => {
  const {name,university}=req.body;
  if (!name?.trim() || !university?.trim()) return res.status(400).json({message:"Name and university are required."});
  req.user.name=name.trim(); req.user.university=university.trim(); await req.user.save();
  res.json({user:safe(req.user)});
});
export const userCounts = asyncHandler(async (_req,res) => {
  const counts=await User.aggregate([{ $group:{_id:"$role",count:{$sum:1}} }]);
  res.json({counts:Object.fromEntries(counts.map(x=>[x._id,x.count]))});
});
