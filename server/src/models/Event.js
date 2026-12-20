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
    status: { type: String, enum: ["Active", "Canceled"], default: "Active" },
    venue: { type: mongoose.Schema.Types.ObjectId, ref: "Venue", default: null },
    sessionDay: { type: Number, min: 1, max: 3, default: null },
    sessionStart: { type: Date, default: null },
    sessionEnd: { type: Date, default: null },
    sessionVersion: { type: Number, default: 0 },
    judgeAssignments: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    judgeAssignmentsFixed: { type: Boolean, default: false },
    attendanceOpen: { type: Boolean, default: false },
    attendanceFinal: { type: Boolean, default: false },
    attendanceFrozen: {
      venue: { type: mongoose.Schema.Types.ObjectId, ref: "Venue", default: null },
      sessionStart: { type: Date, default: null },
      sessionEnd: { type: Date, default: null },
      roster: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    },
    currentPublication: { type: Number, default: 0 },
    publishedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

eventSchema.index({ published: 1, closesAt: 1, code: 1 });

export default mongoose.model("Event", eventSchema);
