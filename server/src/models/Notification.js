import mongoose from "mongoose";
import { NOTICE } from "../config/constants.js";

/** One dated notice for one recipient. Read state persists across sessions. */
const notificationSchema = new mongoose.Schema(
  {
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    action: { type: String, enum: Object.values(NOTICE), required: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true },
    eventCode: { type: String, required: true },
    team: { type: mongoose.Schema.Types.ObjectId, ref: "Team", default: null },
    teamName: { type: String, default: null },
    entry: { type: mongoose.Schema.Types.ObjectId, ref: "Entry", default: null },
    entryId: { type: String, default: null },
    detail: { type: String, default: "" },
    issuedAt: { type: Date, required: true }, // festival clock
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

notificationSchema.index({ recipient: 1, read: 1, createdAt: -1 });

export default mongoose.model("Notification", notificationSchema);
