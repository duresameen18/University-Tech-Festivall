import mongoose from "mongoose";

const appealSchema = new mongoose.Schema({
  event: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true },
  rankingVersion: { type: Number, required: true },
  entry: { type: mongoose.Schema.Types.ObjectId, ref: "Entry", required: true },
  appellant: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  criterion: { type: String, enum: ["Design", "Execution", "Impact"], required: true },
  grounds: { type: String, required: true, trim: true },
  filedAt: { type: Date, required: true },
  status: { type: String, enum: ["Pending", "Accepted", "Rejected"], default: "Pending" },
  reason: { type: String, default: null },
  decidedAt: { type: Date, default: null },
  decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  certifiedScore: { type: Number, min: 0, max: 100, default: null },
  resultingVersion: { type: Number, default: null },
}, { timestamps: true });

appealSchema.index({ event: 1, entry: 1, criterion: 1 }, { unique: true });
export default mongoose.model("Appeal", appealSchema);
