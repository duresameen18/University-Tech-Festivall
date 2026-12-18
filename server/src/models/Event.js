import mongoose from "mongoose";
const eventSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, immutable: true, uppercase: true, trim: true, match: /^[A-Z0-9]+$/ },
  title: { type: String, required: true, trim: true },
  description: { type: String, required: true, trim: true },
  format: { type: String, enum: ["Workshop", "Competition"], required: true },
  capacity: { type: Number, required: true, min: 1, max: 28, validate: Number.isInteger },
  fee: { type: Number, required: true, min: 0, max: 4500, validate: Number.isInteger },
  opensAt: { type: Date, required: true },
  closesAt: { type: Date, required: true },
  organizer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  published: { type: Boolean, default: false }
}, { timestamps: true });
export default mongoose.model("Event", eventSchema);
