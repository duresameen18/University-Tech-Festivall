import mongoose from "mongoose";
const festivalSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  firstDate: { type: String, required: true }, // YYYY-MM-DD in Pakistan local calendar
  clock: { type: Date, required: true },
  datesLocked: { type: Boolean, default: false }
}, { timestamps: true });
export default mongoose.model("Festival", festivalSchema);
