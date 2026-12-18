import dotenv from "dotenv"; import mongoose from "mongoose"; import bcrypt from "bcryptjs"; import User from "./src/models/User.js";
dotenv.config();
if (!process.env.MONGO_URI || !process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) throw new Error("Set MONGO_URI, ADMIN_EMAIL and ADMIN_PASSWORD in server/.env");
await mongoose.connect(process.env.MONGO_URI);
const email=process.env.ADMIN_EMAIL.trim().toLowerCase();
const existing=await User.findOne({email});
if(existing) console.log("An account already exists for",email);
else { await User.create({name:process.env.ADMIN_NAME||"Festival Administrator",email,passwordHash:await bcrypt.hash(process.env.ADMIN_PASSWORD,12),role:"Admin"}); console.log("Administrator created:",email); }
await mongoose.disconnect();
