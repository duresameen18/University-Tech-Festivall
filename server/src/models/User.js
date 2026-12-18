import mongoose from "mongoose";
import { DIVISIONS, ROLES } from "../config/constants.js";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    university: { type: String, default: "", trim: true },
    division: { type: String, enum: DIVISIONS, default: "A" },
    role: { type: String, enum: Object.values(ROLES), default: ROLES.PARTICIPANT },
  },
  { timestamps: true }
);

export default mongoose.model("User", userSchema);
