import mongoose from "mongoose";
import { EVENT_RULES, FORMATS } from "../config/constants.js";

const eventSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, immutable: true, uppercase: true, trim: true, match: /^[A-Z0-9]+$/ },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    format: { type: String, enum: Object.values(FORMATS), required: true },
    capacity: { type: Number, required: true, min: EVENT_RULES.CAPACITY_MIN, max: EVENT_RULES.CAPACITY_MAX, validate: Number.isInteger },
    fee: { type: Number, required: true, min: 0, max: EVENT_RULES.FEE_MAX, validate: Number.isInteger },
    opensAt: { type: Date, required: true },
    closesAt: { type: Date, required: true },
    organizer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    published: { type: Boolean, default: false },
  },
  { timestamps: true }
);

eventSchema.index({ published: 1, closesAt: 1, code: 1 });

export default mongoose.model("Event", eventSchema);
