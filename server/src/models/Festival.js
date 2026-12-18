import mongoose from "mongoose";

/** Single festival record: title, dates and the simulated festival clock. */
const festivalSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    firstDate: { type: String, required: true }, // YYYY-MM-DD, Pakistan calendar
    clock: { type: Date, required: true },
    datesLocked: { type: Boolean, default: false },
    // Incremented by every state-changing action; serializes writes (see utils/transaction.js).
    revision: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export default mongoose.model("Festival", festivalSchema);
