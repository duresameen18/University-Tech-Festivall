import mongoose from "mongoose";
const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  university: { type: String, default: "" },
  division: { type: String, enum: ["A", "B", "C"], default: "A" },
  role: { type: String, enum: ["Participant", "Organizer", "Admin", "Judge"], default: "Participant" }
}, { timestamps: true });
export default mongoose.model("User", userSchema);
